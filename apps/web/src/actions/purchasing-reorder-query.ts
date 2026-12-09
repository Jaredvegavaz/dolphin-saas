import {
  computeReorderSuggestions,
  getUomConversionRatio,
  toDecimal,
  type ReorderRuleItemInput,
  type ReorderUrgency,
} from "@dolphin/domain";
import type {
  PurchasingUomDto,
  ReorderSuggestionDto,
  ReorderSummaryDto,
  ReorderSupplierGroupDto,
} from "@/components/purchasing/types";
import {
  type DbAliasLike,
  type DbUomLike,
  toItemUomContext,
  toUomDefinition,
} from "./purchasing-shared";

const MAX_LOOKBACK_DAYS = 90;

export interface RawReorderRuleRow {
  itemId: string;
  minQty: { toString(): string };
  maxQty: { toString(): string };
  safetyDays: number;
  lookbackDays: number;
  zone: { id: string; name: string };
  preferredSupplierId: string | null;
  preferredSupplier: {
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    leadDays: number;
    paymentDays: number;
    isActive: boolean;
  } | null;
  orderUom: DbUomLike | null;
  item: {
    name: string;
    sku: string | null;
    categoryName: string;
    isActive: boolean;
    isPurchasable: boolean;
    stockUom: DbUomLike;
    purchaseUom: DbUomLike;
    uomAliases: DbAliasLike[];
    branchStates: Array<{
      avgUnitCostCents: number;
      avgCostSubCents: number;
      onHandQty: { toString(): string };
      incomingQty: { toString(): string };
      reservedQty: { toString(): string };
    }>;
    supplierPrices: Array<{
      supplierId: string;
      locationId: string | null;
      unitPriceCents: number;
      leadDays: number;
      supplier: {
        id: string;
        name: string;
        phone: string | null;
        email: string | null;
        leadDays: number;
        paymentDays: number;
        isActive: boolean;
      };
      purchaseUom: DbUomLike;
    }>;
  };
}

export interface RawConsumptionMoveRow {
  itemId: string;
  stockUomDoneQty: { toString(): string };
  doneAt: Date | null;
}

interface RuleAggregation {
  itemId: string;
  itemName: string;
  sku: string | null;
  categoryName: string;
  zoneNames: string[];
  minQty: ReturnType<typeof toDecimal>;
  maxQty: ReturnType<typeof toDecimal>;
  safetyDays: number;
  lookbackDays: number;
  preferredSupplier: {
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    leadDays: number;
    paymentDays: number;
  } | null;
  unitPriceCents: number | undefined;
  resolvedPurchaseUom: PurchasingUomDto;
  avgUnitCostCents: number;
  avgCostSubCents: number;
  onHandQty: string;
  incomingQty: string;
  outgoingQty: string;
  stockUomRaw: DbUomLike;
  aliasesRaw: DbAliasLike[];
  purchaseUomRaw: DbUomLike;
  leadDays: number;
}

export function isUomConvertibleForItem(
  fromUom: DbUomLike,
  stockUom: DbUomLike,
  aliases: readonly DbAliasLike[],
): boolean {
  try {
    getUomConversionRatio(
      toUomDefinition(fromUom),
      toUomDefinition(stockUom),
      toItemUomContext(stockUom, aliases),
    );
    return true;
  } catch {
    return false;
  }
}

export function buildReorderGroupsAndSummary(
  rawRules: readonly RawReorderRuleRow[],
  recentMoves: readonly RawConsumptionMoveRow[],
  locationId: string,
  now: Date = new Date(),
): {
  reorderGroups: ReorderSupplierGroupDto[];
  reorderSummary: ReorderSummaryDto;
} {
  const aggregatedRules = new Map<string, RuleAggregation>();

  for (const rule of rawRules) {
    if (!rule.item.isActive || !rule.item.isPurchasable) continue;
    const branchState = rule.item.branchStates[0];
    const activePrices = rule.item.supplierPrices.filter(
      (p) => p.supplier.isActive,
    );

    const candidateSupplierId =
      rule.preferredSupplierId ?? activePrices[0]?.supplierId ?? null;
    const matchedPrice =
      activePrices.find(
        (p) =>
          p.supplierId === candidateSupplierId && p.locationId === locationId,
      ) ??
      activePrices.find((p) => p.supplierId === candidateSupplierId) ??
      activePrices[0] ??
      null;

    const preferredSupplierRecord =
      rule.preferredSupplier && rule.preferredSupplier.isActive
        ? rule.preferredSupplier
        : (matchedPrice?.supplier ?? null);

    const candidatePurchaseUom =
      rule.orderUom ?? matchedPrice?.purchaseUom ?? rule.item.purchaseUom;
    const safePurchaseUom = isUomConvertibleForItem(
      candidatePurchaseUom,
      rule.item.stockUom,
      rule.item.uomAliases,
    )
      ? candidatePurchaseUom
      : rule.item.stockUom;

    const ruleMin = toDecimal(rule.minQty.toString());
    const ruleMax = toDecimal(rule.maxQty.toString());
    const safeMax = ruleMax.gte(ruleMin) ? ruleMax : ruleMin;
    const existing = aggregatedRules.get(rule.itemId);

    if (existing) {
      existing.minQty = existing.minQty.plus(ruleMin);
      existing.maxQty = existing.maxQty.plus(safeMax);
      existing.safetyDays = Math.max(existing.safetyDays, rule.safetyDays);
      existing.lookbackDays = Math.max(
        existing.lookbackDays,
        Math.min(MAX_LOOKBACK_DAYS, Math.max(1, rule.lookbackDays)),
      );
      if (!existing.zoneNames.includes(rule.zone.name)) {
        existing.zoneNames.push(rule.zone.name);
      }
      continue;
    }

    const baseLeadDays =
      matchedPrice?.leadDays ?? preferredSupplierRecord?.leadDays ?? 0;

    aggregatedRules.set(rule.itemId, {
      itemId: rule.itemId,
      itemName: rule.item.name,
      sku: rule.item.sku,
      categoryName: rule.item.categoryName,
      zoneNames: [rule.zone.name],
      minQty: ruleMin,
      maxQty: safeMax,
      safetyDays: Math.max(0, rule.safetyDays),
      lookbackDays: Math.min(MAX_LOOKBACK_DAYS, Math.max(1, rule.lookbackDays)),
      preferredSupplier: preferredSupplierRecord
        ? {
            id: preferredSupplierRecord.id,
            name: preferredSupplierRecord.name,
            phone: preferredSupplierRecord.phone,
            email: preferredSupplierRecord.email,
            leadDays: preferredSupplierRecord.leadDays,
            paymentDays: preferredSupplierRecord.paymentDays,
          }
        : null,
      unitPriceCents: matchedPrice?.unitPriceCents,
      resolvedPurchaseUom: {
        id: safePurchaseUom.id,
        name: safePurchaseUom.name,
        symbol: safePurchaseUom.symbol,
        dimension: safePurchaseUom.dimension,
        absoluteFactor: safePurchaseUom.absoluteFactor.toString(),
      },
      avgUnitCostCents: branchState?.avgUnitCostCents ?? 0,
      avgCostSubCents: branchState?.avgCostSubCents ?? 0,
      onHandQty: branchState?.onHandQty.toString() ?? "0",
      incomingQty: branchState?.incomingQty.toString() ?? "0",
      outgoingQty: branchState?.reservedQty.toString() ?? "0",
      stockUomRaw: rule.item.stockUom,
      aliasesRaw: rule.item.uomAliases,
      purchaseUomRaw: safePurchaseUom,
      leadDays: Math.max(0, baseLeadDays + rule.safetyDays),
    });
  }

  const ruleInputs: ReorderRuleItemInput[] = [];
  for (const agg of aggregatedRules.values()) {
    const windowCutoff = now.getTime() - agg.lookbackDays * 86_400_000;
    let consumptionTotal = toDecimal(0);
    for (const move of recentMoves) {
      if (move.itemId !== agg.itemId || !move.doneAt) continue;
      if (move.doneAt.getTime() < windowCutoff) continue;
      consumptionTotal = consumptionTotal.plus(
        toDecimal(move.stockUomDoneQty.toString()).abs(),
      );
    }

    ruleInputs.push({
      itemId: agg.itemId,
      itemName: agg.itemName,
      stockUom: toUomDefinition(agg.stockUomRaw),
      aliases: toItemUomContext(agg.stockUomRaw, agg.aliasesRaw).aliases,
      purchaseUom: toUomDefinition(agg.purchaseUomRaw),
      onHandQty: agg.onHandQty,
      incomingQty: agg.incomingQty,
      outgoingQty: agg.outgoingQty,
      minQty: agg.minQty.toString(),
      maxQty: agg.maxQty.toString(),
      leadDays: agg.leadDays,
      lookbackConsumptionQty: consumptionTotal.toString(),
      lookbackDays: agg.lookbackDays,
      packMultiple: 1,
      purchaseUnitCostCents: agg.unitPriceCents,
      avgUnitCostCents: agg.avgUnitCostCents,
      avgCostSubCents: agg.avgCostSubCents,
    });
  }

  const domainReorder = computeReorderSuggestions(ruleInputs);
  const groupMap = new Map<string, ReorderSupplierGroupDto>();

  for (const suggestion of domainReorder.suggestions) {
    const agg = aggregatedRules.get(suggestion.itemId);
    if (!agg) continue;
    const qtyNum = Number(suggestion.suggestedPurchaseQty.toString());
    const fallbackUnitCost =
      qtyNum > 0
        ? Math.round(suggestion.estimatedCostCents / qtyNum)
        : (agg.unitPriceCents ?? 0);
    const unitPriceCents = agg.unitPriceCents ?? fallbackUnitCost;

    const dto: ReorderSuggestionDto = {
      itemId: suggestion.itemId,
      itemName: agg.itemName,
      sku: agg.sku,
      categoryName: agg.categoryName,
      urgency: suggestion.urgency,
      zoneNames: agg.zoneNames,
      stockUomSymbol: agg.stockUomRaw.symbol,
      purchaseUomId: agg.resolvedPurchaseUom.id,
      purchaseUomSymbol: agg.resolvedPurchaseUom.symbol,
      onHandQty: Number(suggestion.onHandQty.toString()),
      incomingQty: Number(suggestion.incomingQty.toString()),
      outgoingQty: Number(suggestion.outgoingQty.toString()),
      forecastedAvailability: Number(suggestion.forecastedAvailability.toString()),
      dailyDemandQty: Number(suggestion.dailyDemandQty.toString()),
      leadDays: suggestion.leadDays,
      arrivalProjection: Number(suggestion.arrivalProjection.toString()),
      minQty: Number(suggestion.minQty.toString()),
      maxQty: Number(suggestion.maxQty.toString()),
      rawShortageStockQty: Number(suggestion.rawShortageStockQty.toString()),
      suggestedPurchaseQty: qtyNum,
      suggestedStockQty: Number(suggestion.suggestedStockQty.toString()),
      unitPriceCents,
      estimatedCostCents: suggestion.estimatedCostCents,
      daysOfStockRemaining:
        suggestion.daysOfStockRemaining !== null
          ? Number(suggestion.daysOfStockRemaining.toString())
          : null,
      preferredSupplierId: agg.preferredSupplier?.id ?? null,
      preferredSupplierName: agg.preferredSupplier?.name ?? null,
    };

    const groupKey = agg.preferredSupplier?.id ?? "__unassigned__";
    const existingGroup = groupMap.get(groupKey);
    if (existingGroup) {
      existingGroup.items.push(dto);
      existingGroup.totalEstimatedCostCents += dto.estimatedCostCents;
      existingGroup.urgentCount += 1;
    } else {
      groupMap.set(groupKey, {
        supplierId: groupKey,
        supplierName:
          agg.preferredSupplier?.name ?? "Sin proveedor preferido",
        phone: agg.preferredSupplier?.phone ?? null,
        email: agg.preferredSupplier?.email ?? null,
        leadDays: agg.preferredSupplier?.leadDays ?? 0,
        paymentDays: agg.preferredSupplier?.paymentDays ?? 0,
        isUnassigned: agg.preferredSupplier === null,
        items: [dto],
        totalEstimatedCostCents: dto.estimatedCostCents,
        urgentCount: 1,
      });
    }
  }

  const urgencyScore: Record<ReorderUrgency, number> = {
    STOCKOUT: 3,
    BELOW_MIN: 2,
    LEAD_RISK: 1,
  };
  const reorderGroups = Array.from(groupMap.values()).sort((a, b) => {
    if (a.isUnassigned !== b.isUnassigned) return a.isUnassigned ? 1 : -1;
    const maxA = Math.max(...a.items.map((i) => urgencyScore[i.urgency]));
    const maxB = Math.max(...b.items.map((i) => urgencyScore[i.urgency]));
    if (maxA !== maxB) return maxB - maxA;
    return a.supplierName.localeCompare(b.supplierName, "es-MX");
  });

  return {
    reorderGroups,
    reorderSummary: {
      evaluatedCount: domainReorder.evaluatedCount,
      totalEstimatedCostCents: domainReorder.totalEstimatedCostCents,
      countsByUrgency: domainReorder.countsByUrgency,
    },
  };
}
