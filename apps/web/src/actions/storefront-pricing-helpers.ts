import { Prisma, type TenantTxClient } from "@dolphin/db";
import {
  computeOrderTaxes,
  formatServiceHour,
  getLocalHourFloat,
  hasMedicalAllergy,
  isWithinServiceHours,
  resolveFiscalPositionTaxes,
  resolvePricelistPrice,
  validateModifierSelections,
  type FiscalPosition as DomainFiscalPosition,
  type ModifierGroupRule,
  type PricelistRule as DomainPricelistRule,
  type TaxableOrderLineInput,
  type TaxDefinition,
} from "@dolphin/domain";
import type { StorefrontCartItemInput } from "@/schemas/storefront";
import { mapDbTaxToDefinition } from "./pos-pricing-engine";
import {
  prepareComboOrderLines,
  type PreparedOrderLine,
} from "./storefront-combo-helpers";
import type { BranchPricingScope } from "./storefront-dispatch-helpers";

export type { BranchPricingScope, PreparedOrderLine };

export async function resolveBranchTaxAndPricelist(
  tx: TenantTxClient,
  scope: BranchPricingScope,
  explicitPricelistId?: string | null,
) {
  const [terminal, activeSession, taxes, categories] = await Promise.all([
    tx.posTerminalConfig.findFirst({
      where: { locationId: scope.locationId, isActive: true },
      orderBy: { createdAt: "asc" },
    }),
    tx.posSession.findFirst({
      where: { locationId: scope.locationId, state: "OPENED" },
      orderBy: { openedAt: "desc" },
    }),
    tx.tax.findMany({
      where: { isActive: true },
      orderBy: [{ sequence: "asc" }, { id: "asc" }],
    }),
    tx.menuCategory.findMany({
      where: { isActive: true },
      select: { id: true, parentId: true },
    }),
  ]);

  const taxCatalog = new Map<string, TaxDefinition>();
  for (const tax of taxes) {
    taxCatalog.set(tax.id, mapDbTaxToDefinition(tax));
  }

  let resolvedFp = null;
  if (scope.taxZone === "BORDER_8") {
    resolvedFp =
      (await tx.fiscalPosition.findFirst({
        where: { isActive: true, name: "Frontera 8%" },
        include: { taxMaps: true },
      })) ??
      (await tx.fiscalPosition.findFirst({
        where: {
          isActive: true,
          name: { contains: "Frontera", mode: "insensitive" },
        },
        include: { taxMaps: true },
      }));
  }
  if (!resolvedFp && terminal?.defaultFiscalPositionId) {
    resolvedFp = await tx.fiscalPosition.findFirst({
      where: { id: terminal.defaultFiscalPositionId, isActive: true },
      include: { taxMaps: true },
    });
  }

  const fiscalPosition: DomainFiscalPosition | null = resolvedFp
    ? {
        id: resolvedFp.id,
        name: resolvedFp.name,
        maps: resolvedFp.taxMaps.map((m) => ({
          sourceTaxId: m.sourceTaxId,
          destTaxId: m.destTaxId,
        })),
      }
    : null;

  const targetPricelistId =
    explicitPricelistId !== undefined
      ? explicitPricelistId
      : (terminal?.defaultPricelistId ?? null);

  let pricelistActive = false;
  let rules: DomainPricelistRule[] = [];
  if (targetPricelistId) {
    const pricelist = await tx.pricelist.findFirst({
      where: {
        id: targetPricelistId,
        isActive: true,
        OR: [{ locationId: null }, { locationId: scope.locationId }],
      },
      include: {
        rules: { where: { isActive: true }, orderBy: { createdAt: "asc" } },
      },
    });
    if (pricelist) {
      pricelistActive = true;
      rules = pricelist.rules.map((r) => ({
        id: r.id,
        scope: r.scope,
        targetId: r.targetId ?? undefined,
        minQty: Number(r.minQty),
        startsAt: r.startsAt,
        endsAt: r.endsAt,
        computeType: r.computeType,
        fixedPriceCents: r.fixedPriceCents ?? undefined,
        discountBps: r.discountBps ?? undefined,
        surchargeCents: 0,
      }));
    }
  }

  const categoryParentMap: Record<string, string | null> = {};
  for (const cat of categories) {
    categoryParentMap[cat.id] = cat.parentId;
  }

  return {
    terminal,
    activeSession,
    taxCatalog,
    fiscalPosition,
    fiscalPositionId: resolvedFp?.id ?? null,
    pricelistId: pricelistActive ? targetPricelistId : null,
    pricelistActive,
    rules,
    categoryParentMap,
  };
}

export async function prepareSelfOrderCartLines(
  tx: TenantTxClient,
  scope: BranchPricingScope,
  items: readonly StorefrontCartItemInput[],
  pricingCtx: Awaited<ReturnType<typeof resolveBranchTaxAndPricelist>>,
  now: Date,
): Promise<
  | {
      ok: true;
      lines: PreparedOrderLine[];
      detectedAllergy: boolean;
      itemsSubtotalInclCents: number;
      baseTaxComputation: ReturnType<typeof computeOrderTaxes>;
      effectiveTaxesByLocalKey: Map<string, TaxDefinition[]>;
    }
  | { ok: false; error: string }
> {
  const activeSnoozes = await tx.itemSnooze.findMany({
    where: {
      locationId: scope.locationId,
      startsAt: { lte: now },
      OR: [{ endsAt: null }, { endsAt: { gt: now } }],
    },
    select: { menuItemId: true },
  });
  const snoozedSet = new Set(activeSnoozes.map((s) => s.menuItemId));

  const localHour = getLocalHourFloat(scope.timezone, now);
  const prepared: PreparedOrderLine[] = [];
  let detectedAllergy = false;

  for (const lineInput of items) {
    const menuItem = await tx.menuItem.findFirst({
      where: {
        id: lineInput.menuItemId,
        isActive: true,
        availableInSelfOrder: true,
        OR: [{ locationId: null }, { locationId: scope.locationId }],
      },
      include: {
        category: { select: { name: true, availableFromHour: true, availableUntilHour: true } },
        taxes: { include: { tax: true } },
        variants: { where: { isActive: true } },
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
                    taxes: { include: { tax: true } },
                    modifierGroups: {
                      orderBy: { sequence: "asc" },
                      include: {
                        modifierGroup: {
                          include: { options: { where: { isActive: true } } },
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
    });

    if (!menuItem) {
      return {
        ok: false,
        error: "Uno de los platillos ya no está disponible para pedidos en línea",
      };
    }
    if (snoozedSet.has(menuItem.id)) {
      return {
        ok: false,
        error: `"${menuItem.name}" está agotado temporalmente en esta sucursal`,
      };
    }
    if (menuItem.category) {
      const { name, availableFromHour: from, availableUntilHour: until } = menuItem.category;
      if (!isWithinServiceHours(from, until, localHour)) {
        return {
          ok: false,
          error: `"${name}" se vende de ${formatServiceHour(from)} a ${formatServiceHour(until)}; ahorita no está disponible`,
        };
      }
    }

    if (
      hasMedicalAllergy(lineInput.kitchenNote) ||
      hasMedicalAllergy(lineInput.customerNote)
    ) {
      detectedAllergy = true;
    }

    if (menuItem.itemType === "COMBO" && menuItem.comboGroups.length > 0) {
      const comboParentPrice = resolvePricelistPrice({
        pricelistActive: pricingCtx.pricelistActive,
        rules: pricingCtx.rules,
        menuItemId: menuItem.id,
        variantId: null,
        categoryIds: menuItem.categoryId ? [menuItem.categoryId] : [],
        categoryParentMap: pricingCtx.categoryParentMap,
        basePriceCents: menuItem.basePriceCents,
        qty: lineInput.qty,
      }).unitPriceCents;

      const comboRes = prepareComboOrderLines({
        menuItem,
        comboParentPriceCents: comboParentPrice,
        lineInput,
        snoozedSet,
      });
      if (!comboRes.ok) return comboRes;
      prepared.push(...comboRes.lines);
      continue;
    }

    const variant = lineInput.variantId
      ? menuItem.variants.find((v) => v.id === lineInput.variantId)
      : undefined;
    if (menuItem.variants.length > 0 && !variant) {
      return {
        ok: false,
        error: `Selecciona una variante para "${menuItem.name}"`,
      };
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

    const modResult = validateModifierSelections(
      modRules,
      lineInput.selectedModifiers,
    );
    if (!modResult.isValid) {
      return {
        ok: false,
        error: modResult.errors[0] ?? "Opciones inválidas",
      };
    }

    const basePrice = variant ? variant.priceCents : menuItem.basePriceCents;
    const resolvedUnitPrice = resolvePricelistPrice({
      pricelistActive: pricingCtx.pricelistActive,
      rules: pricingCtx.rules,
      menuItemId: menuItem.id,
      variantId: variant?.id ?? null,
      categoryIds: menuItem.categoryId ? [menuItem.categoryId] : [],
      categoryParentMap: pricingCtx.categoryParentMap,
      basePriceCents: basePrice,
      qty: lineInput.qty,
    }).unitPriceCents;

    prepared.push({
      clientLineUuid: lineInput.clientLineUuid,
      menuItemId: menuItem.id,
      variantId: variant?.id ?? null,
      comboParentLocalKey: null,
      localKey: lineInput.clientLineUuid,
      categoryId: menuItem.categoryId,
      productNameSnapshot: variant
        ? `${menuItem.name} · ${variant.name}`
        : menuItem.name,
      qty: lineInput.qty,
      unitPriceCents: resolvedUnitPrice,
      modifierExtraCents: modResult.totalExtraCents,
      modifiersSnapshotJson:
        modResult.validatedModifiers.length > 0
          ? (modResult.validatedModifiers as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
      modifiersText:
        modResult.validatedModifiers.length > 0
          ? modResult.validatedModifiers.map((m) => m.name).join(", ")
          : null,
      kitchenNote: lineInput.kitchenNote ?? null,
      customerNote: lineInput.customerNote ?? null,
      hasMedicalAllergyWarning: menuItem.hasMedicalAllergyWarning,
      isZeroComboParent: false,
      rawTaxes: menuItem.taxes
        .filter((mt) => mt.tax.isActive)
        .map((mt) => mapDbTaxToDefinition(mt.tax)),
    });
  }

  const taxInputs: TaxableOrderLineInput[] = [];
  const effectiveTaxesByLocalKey = new Map<string, TaxDefinition[]>();

  for (const line of prepared) {
    const rawTaxes = line.isZeroComboParent ? [] : line.rawTaxes;
    const effectiveUnit = line.unitPriceCents + line.modifierExtraCents;
    const { effectiveTaxes, adjustedUnitPriceCents } =
      resolveFiscalPositionTaxes({
        taxes: rawTaxes,
        fiscalPosition: pricingCtx.fiscalPosition,
        taxCatalog: pricingCtx.taxCatalog,
        unitPriceCents: effectiveUnit,
        preserveIncludedPrice: true,
      });

    effectiveTaxesByLocalKey.set(line.localKey, effectiveTaxes);
    taxInputs.push({
      lineId: line.localKey,
      unitPriceCents: adjustedUnitPriceCents,
      qty: line.qty,
      discountBps: 0,
      taxes: effectiveTaxes,
    });
  }

  const baseTaxComputation = computeOrderTaxes(taxInputs);

  return {
    ok: true,
    lines: prepared,
    detectedAllergy,
    itemsSubtotalInclCents: baseTaxComputation.amountTotalCents,
    baseTaxComputation,
    effectiveTaxesByLocalKey,
  };
}
