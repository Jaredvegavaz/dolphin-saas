import { createId, Prisma, type TenantTxClient } from "@dolphin/db";
import {
  hasMedicalAllergy,
  validateModifierSelections,
  type ModifierGroupRule,
} from "@dolphin/domain";
import type { KitchenTicketItem } from "@dolphin/printing";
import { keepDeclaredAllergy, kitchenAllergyAlerts } from "@/lib/allergy-note";
import type { TenantSessionContext } from "@/lib/session";
import { computeKitchenLineDeltas } from "@/schemas/pos";
import type { SubmitWaiterRoundInput } from "@/schemas/waiter";
import { insertComboOrderLines } from "./pos-combo-helper";
import { formatModifiersText, parseModifiersJson } from "./pos-order-serializer";
import {
  recalculateOrderTotals,
  resolveItemUnitPriceCents,
  resolvePricelistContext,
} from "./pos-pricing-engine";
import { enqueueKitchenDeltaPrintJob } from "./pos-printing-helpers";

export async function insertWaiterRoundLines(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
  order: {
    id: string;
    pricelistId: string | null;
    kitchenNote: string | null;
    hasAllergy: boolean;
    courses: Array<{ id: string; name: string }>;
    lines: Array<{ uuid: string }>;
  },
  input: SubmitWaiterRoundInput,
  now: Date,
): Promise<
  | { ok: true; hasAllergy: boolean; kitchenNote: string | null }
  | { ok: false; error: string }
> {
  const existingLineUuids = new Set(order.lines.map((l) => l.uuid));
  const activeSnoozes = await tx.itemSnooze.findMany({
    where: {
      locationId: ctx.location.id,
      startsAt: { lte: now },
      OR: [{ endsAt: null }, { endsAt: { gt: now } }],
    },
    select: { menuItemId: true },
  });
  const snoozedSet = new Set(activeSnoozes.map((s) => s.menuItemId));
  const plCtx = await resolvePricelistContext(tx, ctx, order.pricelistId);

  let detectedAllergy =
    Boolean(input.hasAllergy) || hasMedicalAllergy(input.orderKitchenNote);

  for (const lineInput of input.lines) {
    if (existingLineUuids.has(lineInput.clientLineUuid)) continue;

    const menuItem = await tx.menuItem.findFirst({
      where: {
        id: lineInput.menuItemId,
        isActive: true,
        availableInPos: true,
        OR: [{ locationId: null }, { locationId: ctx.location.id }],
      },
      include: {
        category: { include: { defaultCourseTemplate: true } },
        variants: { where: { isActive: true } },
        modifierGroups: {
          orderBy: { sequence: "asc" },
          include: {
            modifierGroup: {
              include: { options: { where: { isActive: true }, orderBy: { sequence: "asc" } } },
            },
          },
        },
        comboGroups: {
          orderBy: { sequence: "asc" },
          include: {
            items: {
              include: {
                item: {
                  include: {
                    modifierGroups: {
                      include: {
                        modifierGroup: { include: { options: { where: { isActive: true } } } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!menuItem) {
      return { ok: false, error: "Uno de los platillos ya no está disponible en el menú" };
    }
    if (snoozedSet.has(menuItem.id)) {
      return {
        ok: false,
        error: `"${menuItem.name}" está agotado temporalmente en esta sucursal`,
      };
    }
    if (
      hasMedicalAllergy(lineInput.kitchenNote) ||
      hasMedicalAllergy(lineInput.customerNote)
    ) {
      detectedAllergy = true;
    }

    let targetCourseId = lineInput.orderCourseId ?? null;
    if (!targetCourseId && order.courses.length > 0) {
      const defaultName = menuItem.category?.defaultCourseTemplate?.name;
      const matched = defaultName
        ? order.courses.find((c) => c.name.toLowerCase() === defaultName.toLowerCase())
        : undefined;
      targetCourseId = (matched ?? order.courses[0])?.id ?? null;
    }

    if (menuItem.itemType === "COMBO" && menuItem.comboGroups.length > 0) {
      const comboParentPrice = resolveItemUnitPriceCents({
        ...plCtx,
        menuItemId: menuItem.id,
        categoryId: menuItem.categoryId,
        basePriceCents: menuItem.basePriceCents,
        qty: lineInput.qty,
      });
      const comboRes = await insertComboOrderLines(tx, ctx, {
        orderId: order.id,
        menuItem,
        comboParentPriceCents: comboParentPrice,
        targetCourseId,
        input: {
          orderId: order.id,
          menuItemId: menuItem.id,
          variantId: lineInput.variantId,
          orderCourseId: targetCourseId,
          qty: lineInput.qty,
          selectedModifiers: lineInput.selectedModifiers,
          comboSelections: lineInput.comboSelections,
          kitchenNote: lineInput.kitchenNote,
          customerNote: lineInput.customerNote,
          discountBps: 0,
          clientUuid: lineInput.clientLineUuid,
        },
        snoozedSet,
      });
      if (!comboRes.ok) return { ok: false, error: comboRes.error };
      existingLineUuids.add(lineInput.clientLineUuid);
      continue;
    }

    const variant = lineInput.variantId
      ? menuItem.variants.find((v) => v.id === lineInput.variantId)
      : undefined;
    if (menuItem.variants.length > 0 && !variant) {
      return { ok: false, error: `Selecciona una variante para "${menuItem.name}"` };
    }

    const modRules: ModifierGroupRule[] = menuItem.modifierGroups.map((l) => ({
      id: l.modifierGroup.id,
      name: l.modifierGroup.name,
      selectionType: l.modifierGroup.selectionType,
      minSelection: l.modifierGroup.minSelect,
      maxSelection: l.modifierGroup.maxSelect,
      isRequired: l.modifierGroup.isRequired,
      options: l.modifierGroup.options.map((o) => ({
        id: o.id,
        name: o.name,
        priceExtraCents: o.priceExtraCents,
        isAvailable: o.isActive,
        excludedOptionIds: o.excludedOptionIds,
      })),
    }));

    const modResult = validateModifierSelections(modRules, lineInput.selectedModifiers);
    if (!modResult.isValid) {
      return { ok: false, error: modResult.errors[0] ?? "Modificadores inválidos" };
    }

    const basePrice = variant ? variant.priceCents : menuItem.basePriceCents;
    const resolvedUnitPrice = resolveItemUnitPriceCents({
      ...plCtx,
      menuItemId: menuItem.id,
      variantId: variant?.id ?? null,
      categoryId: menuItem.categoryId,
      basePriceCents: basePrice,
      qty: lineInput.qty,
    });

    await tx.posOrderLine.create({
      data: {
        id: createId(),
        organizationId: ctx.organization.id,
        orderId: order.id,
        uuid: lineInput.clientLineUuid,
        menuItemId: menuItem.id,
        variantId: variant?.id ?? null,
        orderCourseId: targetCourseId,
        productNameSnapshot: variant ? `${menuItem.name} · ${variant.name}` : menuItem.name,
        qty: lineInput.qty,
        unitPriceCents: resolvedUnitPrice,
        modifierExtraCents: modResult.totalExtraCents,
        discountBps: 0,
        subtotalExclCents: 0,
        taxCents: 0,
        subtotalInclCents: 0,
        taxSnapshotJson: [],
        modifiersSnapshotJson:
          modResult.validatedModifiers.length > 0
            ? (modResult.validatedModifiers as unknown as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        kitchenNote: lineInput.kitchenNote ?? null,
        customerNote: lineInput.customerNote ?? null,
      },
    });
    existingLineUuids.add(lineInput.clientLineUuid);
  }

  const kitchenNote =
    input.orderKitchenNote !== undefined
      ? keepDeclaredAllergy(order.kitchenNote, input.orderKitchenNote)
      : order.kitchenNote;

  if (input.orderKitchenNote !== undefined || detectedAllergy) {
    await tx.posOrder.update({
      where: { id: order.id },
      data: {
        kitchenNote,
        // A newly declared allergy needs a new confirmation from the kitchen.
        ...(detectedAllergy
          ? { hasAllergy: true, allergyAckAt: null, allergyAckByEmployeeId: null }
          : {}),
      },
    });
  }

  await recalculateOrderTotals(tx, ctx, order.id);
  return {
    ok: true,
    hasAllergy: order.hasAllergy || detectedAllergy,
    kitchenNote,
  };
}

export async function dispatchWaiterRoundToKitchen(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
  params: {
    orderId: string;
    dailyFolio: number;
    serviceType: string;
    tableName: string | null;
    roundNumber: number;
    isInitialRound: boolean;
    clientRoundUuid: string;
    orderKitchenNote: string | null;
    hasAllergy: boolean;
  },
): Promise<{ ok: true; deltaCount: number } | { ok: false; error: string }> {
  const refreshedLines = await tx.posOrderLine.findMany({
    where: { orderId: params.orderId, comboParentLineId: null },
    orderBy: { createdAt: "asc" },
    include: {
      menuItem: { select: { categoryId: true } },
      prepLines: { select: { deltaQty: true } },
    },
  });

  const sentMap = new Map<string, number>();
  const catMap = new Map<string, string | null>();
  const allergyAlerts = kitchenAllergyAlerts(
    { hasAllergy: params.hasAllergy, kitchenNote: params.orderKitchenNote },
    refreshedLines.flatMap((l) => [l.kitchenNote, l.customerNote]),
  );
  for (const l of refreshedLines) {
    sentMap.set(l.id, l.prepLines.reduce((acc, p) => acc + Number(p.deltaQty), 0));
    catMap.set(l.id, l.menuItem.categoryId);
  }

  const deltaRes = computeKitchenLineDeltas(
    refreshedLines.map((l) => ({
      id: l.id,
      productNameSnapshot: l.productNameSnapshot,
      qty: Number(l.qty),
      modifiersText: formatModifiersText(parseModifiersJson(l.modifiersSnapshotJson)),
      kitchenNote: l.kitchenNote,
    })),
    sentMap,
  );
  if (!deltaRes.hasDeltas) {
    return { ok: false, error: "No hay platillos nuevos por enviar en esta ronda" };
  }

  const prepPrinters = await tx.kitchenPrinter.findMany({
    where: { locationId: ctx.location.id, useType: "PREPARATION", isActive: true },
    orderBy: { createdAt: "asc" },
  });

  const grouped = new Map<
    string,
    {
      printerId: string | null;
      stationName: string;
      paperSize?: "MM_80" | "MM_58";
      deltas: typeof deltaRes.deltas;
    }
  >();

  for (const delta of deltaRes.deltas) {
    const catId = catMap.get(delta.orderLineId) ?? null;
    const printer =
      (catId ? prepPrinters.find((p) => p.routedCategoryIds.includes(catId)) : undefined) ??
      prepPrinters[0];
    const key = printer?.id ?? "__default__";
    const bucket = grouped.get(key) ?? {
      printerId: printer?.id ?? null,
      stationName: printer?.name ?? "Cocina",
      paperSize: printer?.paperSize,
      deltas: [],
    };
    bucket.deltas.push(delta);
    grouped.set(key, bucket);
  }

  let isFirstStation = true;
  for (const stationGroup of grouped.values()) {
    const prepOrder = await tx.prepOrder.create({
      data: {
        id: createId(),
        organizationId: ctx.organization.id,
        locationId: ctx.location.id,
        orderId: params.orderId,
        uuid: isFirstStation ? params.clientRoundUuid : createId(),
        stationName: stationGroup.stationName,
        sentByEmployeeId: ctx.operator?.employeeId ?? null,
      },
    });
    isFirstStation = false;

    for (const d of stationGroup.deltas) {
      await tx.prepLine.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          prepOrderId: prepOrder.id,
          orderLineId: d.orderLineId,
          uuid: createId(),
          productNameSnapshot: d.productNameSnapshot,
          deltaQty: d.deltaQty,
          modifiersText: d.modifiersText,
          note: d.note,
          isCancellation: d.isCancellation,
        },
      });
    }

    const ticketItems: KitchenTicketItem[] = stationGroup.deltas.map((d) => ({
      quantity: Math.abs(d.deltaQty),
      name: d.productNameSnapshot,
      action: d.isCancellation ? "CANCEL" : "ADD",
      selectedModifiers: d.modifiersText
        ? d.modifiersText.split(", ").map((name) => ({ name }))
        : undefined,
      notes: d.note,
    }));

    await enqueueKitchenDeltaPrintJob(tx, ctx, {
      orderId: params.orderId,
      dailyFolio: params.dailyFolio,
      serviceType: params.serviceType,
      tableName: params.tableName,
      courseName: null,
      roundNumber: params.roundNumber,
      allergyAlerts,
      orderKitchenNote: params.orderKitchenNote,
      stationName: stationGroup.stationName,
      printerId: stationGroup.printerId,
      paperSize: stationGroup.paperSize,
      ticketKind: params.isInitialRound ? "PREP" : "DELTA",
      items: ticketItems,
    });
  }

  await tx.posOrderLine.updateMany({
    where: { orderId: params.orderId, kdsItemStatus: "PENDING", qty: { gt: 0 } },
    data: { kdsItemStatus: "IN_PREP" },
  });
  await tx.posOrder.update({
    where: { id: params.orderId },
    data: { kdsStatus: "IN_PREP" },
  });

  return { ok: true, deltaCount: deltaRes.deltas.length };
}
