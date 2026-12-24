import { Prisma, type TenantTxClient } from "@dolphin/db";
import {
  computeOrderTaxes,
  hasMedicalAllergy,
  resolveFiscalPositionTaxes,
  resolvePricelistPrice,
  type FiscalPosition as DomainFiscalPosition,
  type PricelistRule as DomainPricelistRule,
  type TaxableOrderLineInput,
  type TaxDefinition,
} from "@dolphin/domain";
import type { TenantSessionContext } from "@/lib/session";
import { resolveTerminalAndSession } from "./pos-engine";

export function mapDbTaxToDefinition(tax: {
  id: string;
  name: string;
  receiptLabel: string;
  taxCategory: "IVA" | "IEPS" | "ISH" | "OTHER";
  rateBps: number;
  priceInclude: boolean;
  includeBaseAmount: boolean;
  isBaseAffected: boolean;
  sequence: number;
}): TaxDefinition {
  return {
    id: tax.id,
    name: tax.name,
    receiptLabel: tax.receiptLabel,
    taxCategory: tax.taxCategory,
    amountType: "PERCENT",
    rateBps: tax.rateBps,
    fixedCents: 0,
    priceInclude: tax.priceInclude,
    includeBaseAmount: tax.includeBaseAmount,
    isBaseAffected: tax.isBaseAffected,
    sequence: tax.sequence,
    isExempt: false,
  };
}

export async function resolveOrderTaxContext(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
  explicitFiscalPositionId?: string | null,
  terminalDefaultFiscalPositionId?: string | null,
): Promise<{
  taxCatalog: Map<string, TaxDefinition>;
  fiscalPosition: DomainFiscalPosition | null;
  fiscalPositionId: string | null;
}> {
  const taxes = await tx.tax.findMany({
    where: { isActive: true },
    orderBy: [{ sequence: "asc" }, { id: "asc" }],
  });
  const taxCatalog = new Map<string, TaxDefinition>();
  for (const tax of taxes) {
    taxCatalog.set(tax.id, mapDbTaxToDefinition(tax));
  }

  let resolvedFp = null;

  if (ctx.location.taxZone === "BORDER_8") {
    resolvedFp =
      (await tx.fiscalPosition.findFirst({
        where: { isActive: true, name: "Frontera 8%" },
        include: { taxMaps: true },
      })) ??
      (await tx.fiscalPosition.findFirst({
        where: { isActive: true, name: { contains: "Frontera", mode: "insensitive" } },
        include: { taxMaps: true },
      }));
  }

  if (!resolvedFp) {
    const targetId = explicitFiscalPositionId ?? terminalDefaultFiscalPositionId ?? null;
    if (targetId) {
      resolvedFp = await tx.fiscalPosition.findFirst({
        where: { id: targetId, isActive: true },
        include: { taxMaps: true },
      });
    }
  }

  if (!resolvedFp) {
    return { taxCatalog, fiscalPosition: null, fiscalPositionId: null };
  }

  return {
    taxCatalog,
    fiscalPositionId: resolvedFp.id,
    fiscalPosition: {
      id: resolvedFp.id,
      name: resolvedFp.name,
      maps: resolvedFp.taxMaps.map((m) => ({
        sourceTaxId: m.sourceTaxId,
        destTaxId: m.destTaxId,
      })),
    },
  };
}

export async function resolvePricelistContext(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
  pricelistId: string | null,
): Promise<{
  pricelistActive: boolean;
  rules: DomainPricelistRule[];
  categoryParentMap: Record<string, string | null>;
}> {
  const categories = await tx.menuCategory.findMany({
    where: { isActive: true },
    select: { id: true, parentId: true },
  });
  const categoryParentMap: Record<string, string | null> = {};
  for (const cat of categories) {
    categoryParentMap[cat.id] = cat.parentId;
  }

  if (!pricelistId) {
    return { pricelistActive: false, rules: [], categoryParentMap };
  }

  const pricelist = await tx.pricelist.findFirst({
    where: {
      id: pricelistId,
      isActive: true,
      OR: [{ locationId: null }, { locationId: ctx.location.id }],
    },
    include: {
      rules: { where: { isActive: true }, orderBy: { createdAt: "asc" } },
    },
  });

  if (!pricelist) {
    return { pricelistActive: false, rules: [], categoryParentMap };
  }

  const rules: DomainPricelistRule[] = pricelist.rules.map((r) => ({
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

  return { pricelistActive: pricelist.isActive, rules, categoryParentMap };
}

export function resolveItemUnitPriceCents(params: {
  pricelistActive: boolean;
  rules: readonly DomainPricelistRule[];
  categoryParentMap: Record<string, string | null>;
  menuItemId: string;
  variantId?: string | null;
  categoryId?: string | null;
  basePriceCents: number;
  qty: number;
}): number {
  const result = resolvePricelistPrice({
    pricelistActive: params.pricelistActive,
    rules: params.rules,
    menuItemId: params.menuItemId,
    variantId: params.variantId ?? null,
    categoryIds: params.categoryId ? [params.categoryId] : [],
    categoryParentMap: params.categoryParentMap,
    basePriceCents: params.basePriceCents,
    qty: params.qty,
  });
  return result.unitPriceCents;
}

export async function recalculateOrderTotals(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
  orderId: string,
): Promise<void> {
  const order = await tx.posOrder.findFirst({
    where: { id: orderId, locationId: ctx.location.id },
    include: {
      lines: {
        orderBy: { createdAt: "asc" },
        include: {
          menuItem: {
            include: { taxes: { include: { tax: true } } },
          },
        },
      },
    },
  });
  if (!order) throw new Error("Pedido no encontrado");

  const { terminal } = await resolveTerminalAndSession(tx, ctx);
  const { taxCatalog, fiscalPosition, fiscalPositionId } =
    await resolveOrderTaxContext(
      tx,
      ctx,
      order.fiscalPositionId,
      terminal?.defaultFiscalPositionId,
    );

  const taxInputs: TaxableOrderLineInput[] = [];
  const effectiveTaxesByLineId = new Map<string, TaxDefinition[]>();
  let totalDiscountCents = 0;

  for (const line of order.lines) {
    const qtyNum = Number(line.qty);
    const isZeroComboParent =
      line.unitPriceCents === 0 &&
      line.modifierExtraCents === 0 &&
      line.menuItem.itemType === "COMBO";

    const rawTaxes = isZeroComboParent
      ? []
      : line.menuItem.taxes
          .filter((mt) => mt.tax.isActive)
          .map((mt) => mapDbTaxToDefinition(mt.tax));

    const effectiveUnitCents = line.unitPriceCents + line.modifierExtraCents;
    const { effectiveTaxes, adjustedUnitPriceCents } =
      resolveFiscalPositionTaxes({
        taxes: rawTaxes,
        fiscalPosition,
        taxCatalog,
        unitPriceCents: effectiveUnitCents,
        preserveIncludedPrice: true,
      });

    effectiveTaxesByLineId.set(line.id, effectiveTaxes);
    taxInputs.push({
      lineId: line.id,
      unitPriceCents: adjustedUnitPriceCents,
      qty: qtyNum,
      discountBps: line.discountBps,
      taxes: effectiveTaxes,
    });

    if (line.discountBps > 0 && qtyNum > 0) {
      totalDiscountCents += Math.round(
        adjustedUnitPriceCents * qtyNum * (line.discountBps / 10000),
      );
    }
  }

  const computed = computeOrderTaxes(taxInputs);
  const computedById = new Map(computed.lines.map((l) => [l.lineId, l]));

  // A dish that contains allergens is not an allergy: only what someone wrote counts.
  let hasAllergyFromNotes = false;
  for (const line of order.lines) {
    if (
      Number(line.qty) > 0 &&
      (hasMedicalAllergy(line.kitchenNote) || hasMedicalAllergy(line.customerNote))
    ) {
      hasAllergyFromNotes = true;
    }
    const lineRes = computedById.get(line.id);
    if (!lineRes) continue;

    const effTaxes = effectiveTaxesByLineId.get(line.id) ?? [];
    const taxSnapshot = effTaxes.map((t) => ({
      id: t.id,
      code: t.receiptLabel ?? t.name,
      name: t.name,
      taxCategory: t.taxCategory,
      rateBps: t.rateBps,
      priceInclude: t.priceInclude,
      includeBaseAmount: t.includeBaseAmount,
      isBaseAffected: t.isBaseAffected,
      sequence: t.sequence,
    }));

    await tx.posOrderLine.update({
      where: { id: line.id },
      data: {
        subtotalExclCents: lineRes.subtotalExclCents,
        taxCents: lineRes.taxCents,
        subtotalInclCents: lineRes.subtotalInclCents,
        taxSnapshotJson: taxSnapshot as Prisma.InputJsonValue,
      },
    });
  }

  const nextTotalCents =
    computed.amountTotalCents + order.tipCents + order.roundingDiffCents;

  await tx.posOrder.update({
    where: { id: order.id },
    data: {
      fiscalPositionId,
      subtotalExclCents: computed.amountSubtotalCents,
      taxCents: computed.amountTaxCents,
      discountCents: totalDiscountCents,
      totalCents: nextTotalCents,
      hasAllergy: order.hasAllergy || hasAllergyFromNotes,
    },
  });
}
