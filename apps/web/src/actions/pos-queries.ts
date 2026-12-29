import { getTenantDb } from "@dolphin/db";
import type {
  PosCatalogCategoryDto,
  PosCatalogItemDto,
  PosModifierGroupDto,
  PosWorkspaceBootstrap,
} from "@/components/pos/types";
import { allowanceFromSession } from "@/lib/manager-approval";
import type { TenantSessionContext } from "@/lib/session";
import { getPosPermissionsDto } from "./pos-engine";
import { getFloorPlanBootstrap } from "./pos-floor-query";
import { loadOrderDetailDto } from "./pos-order-serializer";

interface RawModifierGroupLink {
  modifierGroup: {
    id: string;
    name: string;
    selectionType: "SINGLE" | "MULTI";
    minSelect: number;
    maxSelect: number;
    isRequired: boolean;
    sequence: number;
    options: Array<{
      id: string;
      name: string;
      priceExtraCents: number;
      excludedOptionIds: string[];
      sequence: number;
    }>;
  };
}

function mapModifierGroups(links: readonly RawModifierGroupLink[]): PosModifierGroupDto[] {
  return links.map((l) => ({
    id: l.modifierGroup.id,
    name: l.modifierGroup.name,
    selectionType: l.modifierGroup.selectionType,
    minSelect: l.modifierGroup.minSelect,
    maxSelect: l.modifierGroup.maxSelect,
    isRequired: l.modifierGroup.isRequired,
    sequence: l.modifierGroup.sequence,
    options: l.modifierGroup.options.map((opt) => ({
      id: opt.id,
      name: opt.name,
      priceExtraCents: opt.priceExtraCents,
      excludedOptionIds: opt.excludedOptionIds,
      sequence: opt.sequence,
    })),
  }));
}

export async function getPosWorkspaceBootstrap(
  ctx: TenantSessionContext,
  options?: { tableId?: string; orderId?: string },
): Promise<PosWorkspaceBootstrap> {
  const db = getTenantDb(ctx.tenantCtx);
  const now = new Date();

  const [
    floorPlan,
    categories,
    rawItems,
    snoozes,
    pricelists,
    paymentMethods,
    courseTemplates,
    terminal,
    activeSession,
    openOrders,
  ] = await Promise.all([
    getFloorPlanBootstrap(ctx),
    db.menuCategory.findMany({
      where: {
        isActive: true,
        OR: [{ locationId: null }, { locationId: ctx.location.id }],
      },
      orderBy: [{ sequence: "asc" }, { name: "asc" }],
    }),
    db.menuItem.findMany({
      where: {
        isActive: true,
        availableInPos: true,
        OR: [{ locationId: null }, { locationId: ctx.location.id }],
      },
      orderBy: [{ isFavorite: "desc" }, { sequence: "asc" }, { name: "asc" }],
      include: {
        variants: { where: { isActive: true }, orderBy: { priceCents: "asc" } },
        taxes: { include: { tax: true } },
        modifierGroups: {
          orderBy: { sequence: "asc" },
          include: {
            modifierGroup: {
              include: {
                options: { where: { isActive: true }, orderBy: { sequence: "asc" } },
              },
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
                      orderBy: { sequence: "asc" },
                      include: {
                        modifierGroup: {
                          include: {
                            options: { where: { isActive: true }, orderBy: { sequence: "asc" } },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    }),
    db.itemSnooze.findMany({
      where: {
        locationId: ctx.location.id,
        startsAt: { lte: now },
        OR: [{ endsAt: null }, { endsAt: { gt: now } }],
      },
      orderBy: { createdAt: "desc" },
    }),
    db.pricelist.findMany({
      where: {
        isActive: true,
        OR: [{ locationId: null }, { locationId: ctx.location.id }],
      },
      orderBy: { createdAt: "asc" },
    }),
    db.paymentMethodConfig.findMany({
      where: { locationId: ctx.location.id, isActive: true },
      orderBy: [{ sequence: "asc" }, { name: "asc" }],
    }),
    db.courseTemplate.findMany({
      where: { OR: [{ locationId: null }, { locationId: ctx.location.id }] },
      orderBy: { sequence: "asc" },
    }),
    db.posTerminalConfig.findFirst({
      where: { locationId: ctx.location.id, isActive: true },
      orderBy: { createdAt: "asc" },
    }),
    db.posSession.findFirst({
      where: { locationId: ctx.location.id, state: "OPENED" },
      orderBy: { openedAt: "desc" },
    }),
    db.posOrder.findMany({
      where: { locationId: ctx.location.id, state: "DRAFT" },
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { table: { select: { name: true } } },
    }),
  ]);

  const snoozeByItemId = new Map<string, string | null>();
  for (const s of snoozes) {
    if (!snoozeByItemId.has(s.menuItemId)) {
      snoozeByItemId.set(s.menuItemId, s.reason ?? null);
    }
  }

  const isBorder = ctx.location.taxZone === "BORDER_8";
  const items: PosCatalogItemDto[] = rawItems.map((item) => {
    const taxLabels = item.taxes
      .filter((t) => t.tax.isActive)
      .map((t) =>
        isBorder && t.tax.taxCategory === "IVA" && t.tax.rateBps === 1600
          ? "IVA 8%"
          : t.tax.receiptLabel,
      );

    return {
      id: item.id,
      categoryId: item.categoryId,
      name: item.name,
      description: item.description,
      sku: item.sku,
      barcode: item.barcode,
      imageUrl: item.imageUrl,
      itemType: item.itemType,
      basePriceCents: item.basePriceCents,
      prepTimeMinutes: item.prepTimeMinutes,
      isFavorite: item.isFavorite,
      sequence: item.sequence,
      snoozed: snoozeByItemId.has(item.id),
      snoozeReason: snoozeByItemId.get(item.id) ?? null,
      effectiveTaxRateLabel: taxLabels.join(" + ") || "Sin impuesto",
      hasMedicalAllergyWarning: item.hasMedicalAllergyWarning,
      allergenTags: item.allergenTags,
      variants: item.variants.map((v) => ({
        id: v.id,
        name: v.name,
        sku: v.sku,
        barcode: v.barcode,
        priceCents: v.priceCents,
      })),
      modifierGroups: mapModifierGroups(item.modifierGroups),
      comboGroups: item.comboGroups.map((cg) => ({
        id: cg.id,
        name: cg.name,
        basePriceCents: cg.basePriceCents,
        qtyFree: cg.qtyFree,
        qtyMax: cg.qtyMax,
        isUpsell: cg.isUpsell,
        sequence: cg.sequence,
        items: cg.items.map((ci) => ({
          id: ci.id,
          itemId: ci.itemId,
          name: ci.item.name,
          extraPriceCents: ci.extraPriceCents,
          snoozed: snoozeByItemId.has(ci.itemId),
          modifierGroups: mapModifierGroups(ci.item.modifierGroups),
        })),
      })),
    };
  });

  let targetOrderId = options?.orderId ?? null;
  if (!targetOrderId && options?.tableId) {
    const matchedTable = floorPlan.tables.find((t) => t.id === options.tableId);
    const rootTableId = matchedTable?.parentTableId ?? options.tableId;
    const tableOrder = openOrders.find(
      (o) => o.tableId === rootTableId && !o.splitParentOrderId,
    );
    targetOrderId = tableOrder?.id ?? null;
  }

  const activeOrder = targetOrderId ? await loadOrderDetailDto(db, ctx, targetOrderId) : null;

  const categoryDtos: PosCatalogCategoryDto[] = categories.map((cat) => ({
    id: cat.id,
    name: cat.name,
    parentId: cat.parentId,
    sequence: cat.sequence,
    colorToken: cat.colorToken,
    availableFromHour: cat.availableFromHour,
    availableUntilHour: cat.availableUntilHour,
    defaultCourseTemplateId: cat.defaultCourseTemplateId,
  }));

  return {
    locationId: ctx.location.id,
    locationName: ctx.location.name,
    timezone: ctx.location.timezone,
    taxZone: ctx.location.taxZone,
    tables: floorPlan.tables,
    pricelists: pricelists.map((pl) => ({
      id: pl.id,
      name: pl.name,
      isDefault: terminal?.defaultPricelistId === pl.id,
    })),
    paymentMethods: paymentMethods.map((pm) => ({
      id: pm.id,
      name: pm.name,
      bucket: pm.bucket,
      satFormaPagoCode: pm.satFormaPagoCode,
      opensCashDrawer: pm.opensCashDrawer,
      sequence: pm.sequence,
    })),
    categories: categoryDtos,
    items,
    courseTemplates: courseTemplates.map((ct) => ({
      id: ct.id,
      name: ct.name,
      sequence: ct.sequence,
    })),
    terminal: terminal
      ? {
          id: terminal.id,
          name: terminal.name,
          mode: terminal.mode,
          cashControlEnabled: terminal.cashControlEnabled,
          roundingIncrementCents: terminal.roundingIncrementCents,
          onlyRoundCashMethod: terminal.onlyRoundCashMethod,
          tipPresetBps: terminal.tipPresetBps,
          defaultPricelistId: terminal.defaultPricelistId,
        }
      : null,
    activeSession: activeSession
      ? {
          id: activeSession.id,
          code: activeSession.code,
          state: activeSession.state,
          openedAtIso: activeSession.openedAt.toISOString(),
          openingCashCents: activeSession.openingCashCents,
          expectedCashCents: activeSession.expectedCashCents,
        }
      : null,
    activeOrder,
    openOrders: openOrders.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      dailyFolio: o.dailyFolio,
      createdAtIso: o.createdAt.toISOString(),
      serviceType: o.serviceType,
      tableName: o.table?.name ?? null,
      customerName: o.customerName,
      totalCents: o.totalCents,
    })),
    permissions: getPosPermissionsDto(ctx, allowanceFromSession(ctx, terminal)),
    activeOperatorName: ctx.operator?.fullName ?? null,
  };
}
