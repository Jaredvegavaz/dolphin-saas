import { toDecimal } from "@dolphin/domain";
import { computeLiveStockValuationCents } from "@/schemas/inventory";
import { formatQty } from "./inventory-utils";
import type { InventoryItemDto, ReorderRuleDto } from "./types";

export type StockStatus = "negative" | "low" | "ok" | "unset";
export type StockStatusFilter = "all" | "low" | "negative" | "prep";

export const ALL_ZONES = "all";

export const STOCK_STATUS_META: Record<
  StockStatus,
  { label: string; variant: "danger" | "warning" | "available" | "neutral" }
> = {
  negative: { label: "Revisar conteo", variant: "danger" },
  low: { label: "Por acabarse", variant: "warning" },
  ok: { label: "Suficiente", variant: "available" },
  unset: { label: "Sin mínimo", variant: "neutral" },
};

export interface StockRow {
  item: InventoryItemDto;
  qty: string;
  valuationCents: number;
  rule: ReorderRuleDto | null;
  status: StockStatus;
}

const STATUS_ORDER: Record<StockStatus, number> = { negative: 0, low: 1, ok: 2, unset: 2 };

/** "11906.67" → "11,906.67 g" */
export function formatStockQty(value: string, symbol: string): string {
  const [whole = "0", decimals] = formatQty(value, 2).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, ",");
  return `${grouped}${decimals ? `.${decimals}` : ""} ${symbol}`;
}

export function toStockRow(item: InventoryItemDto, zoneId: string = ALL_ZONES): StockRow {
  const inZone = zoneId !== ALL_ZONES;
  const qty = inZone
    ? (item.balances.find((b) => b.zoneId === zoneId)?.quantity ?? "0")
    : item.onHandQty;
  const rule =
    (inZone ? item.reorderRules.find((r) => r.zoneId === zoneId) : undefined) ??
    item.reorderRules[0] ??
    null;
  const hasMinimum = rule !== null && toDecimal(rule.minQty).gt(0);
  return {
    item,
    qty,
    valuationCents: inZone
      ? computeLiveStockValuationCents(qty, item.avgUnitCostCents, item.avgCostSubCents)
      : item.valuationCents,
    rule,
    status: toDecimal(qty).lt(0)
      ? "negative"
      : item.isLowStock
        ? "low"
        : hasMinimum
          ? "ok"
          : "unset",
  };
}

/** Rows for the stock list: what needs attention first, then alphabetical. */
export function buildStockRows(
  items: readonly InventoryItemDto[],
  filters: { zoneId: string; status: StockStatusFilter; search: string },
): StockRow[] {
  const needle = filters.search.trim().toLowerCase();
  return items
    .filter((item) => {
      if (filters.zoneId !== ALL_ZONES) {
        const belongs =
          item.balances.some((b) => b.zoneId === filters.zoneId) ||
          item.reorderRules.some((r) => r.zoneId === filters.zoneId);
        if (!belongs) return false;
      }
      if (filters.status === "low" && !item.isLowStock) return false;
      if (filters.status === "negative" && !item.isNegativeStock) return false;
      if (filters.status === "prep" && !item.isPrepBatch) return false;
      if (!needle) return true;
      return [item.name, item.sku, item.barcode, item.categoryName]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    })
    .map((item) => toStockRow(item, filters.zoneId))
    .sort(
      (a, b) =>
        STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
        a.item.name.localeCompare(b.item.name, "es-MX"),
    );
}
