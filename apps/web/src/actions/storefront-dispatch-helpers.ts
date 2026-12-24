import { createId, Prisma, type TaxZone, type TenantTxClient } from "@dolphin/db";
import {
  calculateNextOrderNumber,
  computeOrderTaxes,
  getDailyOrderNumberDateRange,
  resolveFiscalPositionTaxes,
  type FiscalPosition as DomainFiscalPosition,
  type TaxableOrderLineInput,
  type TaxDefinition,
} from "@dolphin/domain";
import { kitchenAllergyAlerts } from "@/lib/allergy-note";
import { dispatchToKitchens, type KitchenDispatchInput } from "@/lib/kitchen-dispatch";
import { lockBranchFolios } from "@/lib/order-locks";
import { mapDbTaxToDefinition } from "./pos-pricing-engine";

export interface BranchPricingScope {
  organizationId: string;
  locationId: string;
  organizationName: string;
  locationSlug: string;
  timezone: string;
  taxZone: TaxZone;
}

export async function allocateBranchDailyOrderMeta(
  tx: TenantTxClient,
  scope: BranchPricingScope,
  activeSessionOpenedAt: Date | null,
): Promise<{ dailyFolio: number; orderNumber: string; ticketCode: string }> {
  const now = new Date();
  const range = getDailyOrderNumberDateRange(
    scope.timezone,
    activeSessionOpenedAt,
    now,
  );
  await lockBranchFolios(tx, scope.locationId);
  const lastOrder = await tx.posOrder.findFirst({
    where: {
      locationId: scope.locationId,
      createdAt: { gte: range.start, lte: range.end },
    },
    orderBy: { dailyFolio: "desc" },
    select: { dailyFolio: true },
  });

  const dailyFolio = calculateNextOrderNumber(lastOrder?.dailyFolio ?? null);
  const slugPrefix =
    scope.locationSlug
      .replace(/[^a-zA-Z0-9]/g, "")
      .slice(0, 3)
      .toUpperCase() || "POS";
  const year = new Intl.DateTimeFormat("en-CA", {
    timeZone: scope.timezone,
    year: "numeric",
  }).format(now);
  const suffix = createId().slice(-4).toUpperCase();
  return {
    dailyFolio,
    orderNumber: `${slugPrefix}-${year}-${String(dailyFolio).padStart(4, "0")}-${suffix}`,
    ticketCode: `${slugPrefix}${String(dailyFolio).padStart(3, "0")}${suffix.slice(0, 2)}`,
  };
}

export async function recalculateBranchOrderTaxes(
  tx: TenantTxClient,
  params: {
    orderId: string;
    taxCatalog: ReadonlyMap<string, TaxDefinition>;
    fiscalPosition: DomainFiscalPosition | null;
    tipCents: number;
    roundingDiffCents: number;
  },
): Promise<{
  subtotalExclCents: number;
  taxCents: number;
  totalCents: number;
}> {
  const allLines = await tx.posOrderLine.findMany({
    where: { orderId: params.orderId },
    orderBy: { createdAt: "asc" },
    include: {
      menuItem: {
        select: {
          itemType: true,
          taxes: { include: { tax: true } },
        },
      },
    },
  });

  const taxInputs: TaxableOrderLineInput[] = [];
  const effById = new Map<string, TaxDefinition[]>();

  for (const l of allLines) {
    const isZeroComboParent =
      l.unitPriceCents === 0 &&
      l.modifierExtraCents === 0 &&
      l.menuItem.itemType === "COMBO";
    const rawTaxes = isZeroComboParent
      ? []
      : l.menuItem.taxes
          .filter((mt) => mt.tax.isActive)
          .map((mt) => mapDbTaxToDefinition(mt.tax));

    const effectiveUnit = l.unitPriceCents + l.modifierExtraCents;
    const { effectiveTaxes, adjustedUnitPriceCents } =
      resolveFiscalPositionTaxes({
        taxes: rawTaxes,
        fiscalPosition: params.fiscalPosition,
        taxCatalog: params.taxCatalog,
        unitPriceCents: effectiveUnit,
        preserveIncludedPrice: true,
      });

    effById.set(l.id, effectiveTaxes);
    taxInputs.push({
      lineId: l.id,
      unitPriceCents: adjustedUnitPriceCents,
      qty: Number(l.qty),
      discountBps: l.discountBps,
      taxes: effectiveTaxes,
    });
  }

  const computed = computeOrderTaxes(taxInputs);
  const computedMap = new Map(computed.lines.map((l) => [l.lineId, l]));

  for (const l of allLines) {
    const row = computedMap.get(l.id);
    if (!row) continue;
    const effTaxes = effById.get(l.id) ?? [];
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
      where: { id: l.id },
      data: {
        subtotalExclCents: row.subtotalExclCents,
        taxCents: row.taxCents,
        subtotalInclCents: row.subtotalInclCents,
        taxSnapshotJson: taxSnapshot as Prisma.InputJsonValue,
      },
    });
  }

  return {
    subtotalExclCents: computed.amountSubtotalCents,
    taxCents: computed.amountTaxCents,
    totalCents:
      computed.amountTotalCents + params.tipCents + params.roundingDiffCents,
  };
}

export async function dispatchSelfOrderKitchenTickets(
  tx: TenantTxClient,
  scope: BranchPricingScope,
  params: Omit<KitchenDispatchInput, "ticketKind" | "allergyAlerts"> & {
    senderLabel: string;
    hasAllergy: boolean;
  },
): Promise<void> {
  const { senderLabel, hasAllergy, ...input } = params;
  await dispatchToKitchens(
    tx,
    {
      organizationId: scope.organizationId,
      organizationName: scope.organizationName,
      locationId: scope.locationId,
      timezone: scope.timezone,
      senderName: senderLabel,
      senderEmployeeId: null,
    },
    {
      ...input,
      ticketKind: input.roundNumber === 1 ? "PREP" : "DELTA",
      allergyAlerts: kitchenAllergyAlerts(
        { hasAllergy, kitchenNote: input.orderKitchenNote },
        input.lines.map((line) => line.note),
      ),
    },
  );
}
