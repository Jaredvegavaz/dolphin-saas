import { toCentsFromPesos } from "@dolphin/domain";
import { formatQty } from "./inventory-utils";
import type { InventoryItemDto, StorageZoneDto, UomDto } from "./types";

export const NOT_SOLD_AS_IS = "__none__";
/** Without a maximum, a purchase refills up to twice the minimum. */
const DEFAULT_REFILL_TIMES = 2;

/** What the supply form holds while someone types. */
export interface ItemDraft {
  name: string;
  sku: string;
  barcode: string;
  categoryName: string;
  menuItemId: string;
  stockUomId: string;
  purchaseUomId: string;
  isIngredient: boolean;
  isPrepBatch: boolean;
  isPurchasable: boolean;
  trackInventory: boolean;
  useAlias: boolean;
  aliasUomId: string;
  aliasFactor: string;
  aliasBarcode: string;
  /** Where it is kept: first stock and running-low notice. */
  zoneId: string;
  minQty: string;
  maxQty: string;
  initialQty: string;
  unitCostPesos: string;
}

function quantityOrBlank(value: string | undefined): string {
  return value && Number(value) > 0 ? formatQty(value, 2) : "";
}

export function seedItemDraft(
  item: InventoryItemDto | null,
  uoms: readonly UomDto[],
  zones: readonly StorageZoneDto[],
): ItemDraft {
  // Kilos and litres keep the cost exact; a recipe can still ask for grams.
  const defaultUomId = uoms.find((uom) => uom.symbol === "kg")?.id ?? uoms[0]?.id ?? "";
  const stockUomId = item?.stockUomId ?? defaultUomId;
  const alias = item?.aliases[0];
  const rule = item?.reorderRules[0];
  return {
    name: item?.name ?? "",
    sku: item?.sku ?? "",
    barcode: item?.barcode ?? "",
    categoryName: item?.categoryName ?? "Ingredientes",
    menuItemId: item?.menuItemId ?? NOT_SOLD_AS_IS,
    stockUomId,
    purchaseUomId: item?.purchaseUomId ?? defaultUomId,
    isIngredient: item?.isIngredient ?? true,
    isPrepBatch: item?.isPrepBatch ?? false,
    isPurchasable: item?.isPurchasable ?? true,
    trackInventory: item?.trackInventory ?? true,
    useAlias: Boolean(alias),
    aliasUomId: alias?.uomId ?? uoms.find((uom) => uom.id !== stockUomId)?.id ?? "",
    aliasFactor: alias ? formatQty(alias.customToStock, 4) : "",
    aliasBarcode: alias?.barcode ?? "",
    zoneId: rule?.zoneId ?? zones.find((zone) => zone.isDefaultStock)?.id ?? zones[0]?.id ?? "",
    minQty: quantityOrBlank(rule?.minQty),
    maxQty: quantityOrBlank(rule?.maxQty),
    initialQty: "",
    unitCostPesos: "",
  };
}

/** Integer cents, or null when the text is not an amount. */
export function parseCostCents(raw: string): number | null {
  const cleaned = raw.trim().replace(/[$,\s]/g, "");
  if (!cleaned) return 0;
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
  try {
    return toCentsFromPesos(cleaned);
  } catch {
    return null;
  }
}

/** The stock to order up to when only the minimum was given. */
export function resolveMaxQty(minQty: string, maxQty: string): string {
  if (maxQty.trim()) return maxQty;
  const minimum = Number(minQty);
  return Number.isFinite(minimum) ? String(minimum * DEFAULT_REFILL_TIMES) : minQty;
}

export function toItemInput(
  draft: ItemDraft,
  item: InventoryItemDto | null,
  unitCostCents: number,
) {
  const hasNotice = draft.zoneId !== "" && (draft.minQty.trim() || draft.maxQty.trim()) !== "";
  return {
    id: item?.id,
    name: draft.name,
    sku: draft.sku || null,
    barcode: draft.barcode || null,
    categoryName: draft.categoryName,
    menuItemId: draft.menuItemId === NOT_SOLD_AS_IS ? null : draft.menuItemId,
    isIngredient: draft.isIngredient,
    isPrepBatch: draft.isPrepBatch,
    isPurchasable: draft.isPurchasable,
    trackInventory: draft.trackInventory,
    stockUomId: draft.stockUomId,
    purchaseUomId: draft.purchaseUomId,
    isActive: item?.isActive ?? true,
    alias:
      draft.useAlias && draft.aliasUomId
        ? {
            uomId: draft.aliasUomId,
            customToStock: draft.aliasFactor,
            barcode: draft.aliasBarcode || null,
          }
        : null,
    reorderRule: hasNotice
      ? {
          zoneId: draft.zoneId,
          minQty: draft.minQty.trim() || "0",
          maxQty: resolveMaxQty(draft.minQty.trim() || "0", draft.maxQty),
          safetyDays: item?.reorderRules[0]?.safetyDays ?? 2,
        }
      : null,
    initialStock:
      !item && draft.zoneId && Number(draft.initialQty) > 0
        ? { zoneId: draft.zoneId, quantity: draft.initialQty, unitCostCents }
        : null,
  };
}
