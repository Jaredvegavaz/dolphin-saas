import type {
  PurchaseOrderState,
  StorageZoneUsage,
  UomDimension,
} from "@dolphin/db";
import type { ReorderUrgency } from "@dolphin/domain";

export type PurchasingActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export interface PurchasingUomDto {
  id: string;
  name: string;
  symbol: string;
  dimension: UomDimension;
  absoluteFactor: string;
}

export interface PurchasingZoneDto {
  id: string;
  name: string;
  usage: StorageZoneUsage;
  isDefaultStock: boolean;
}

export interface PurchasingItemOptionDto {
  id: string;
  name: string;
  sku: string | null;
  categoryName: string;
  stockUom: PurchasingUomDto;
  purchaseUom: PurchasingUomDto;
  avgUnitCostCents: number;
  lastCostCents: number;
  onHandQty: number;
  incomingQty: number;
  convertibleUomIds: string[];
}

export interface SupplierPriceEntryDto {
  id: string;
  supplierId: string;
  itemId: string;
  itemName: string;
  itemSku: string | null;
  stockUomSymbol: string;
  purchaseUomId: string;
  purchaseUomSymbol: string;
  locationId: string | null;
  locationName: string | null;
  vendorSku: string | null;
  minQty: number;
  unitPriceCents: number;
  leadDays: number;
  priority: number;
}

export interface SupplierDto {
  id: string;
  name: string;
  taxId: string | null;
  email: string | null;
  phone: string | null;
  paymentDays: number;
  leadDays: number;
  notes: string | null;
  isActive: boolean;
  poCount: number;
  priceEntries: SupplierPriceEntryDto[];
}

export interface ReorderSuggestionDto {
  itemId: string;
  itemName: string;
  sku: string | null;
  categoryName: string;
  urgency: ReorderUrgency;
  zoneNames: string[];
  stockUomSymbol: string;
  purchaseUomId: string;
  purchaseUomSymbol: string;
  onHandQty: number;
  incomingQty: number;
  outgoingQty: number;
  forecastedAvailability: number;
  dailyDemandQty: number;
  leadDays: number;
  arrivalProjection: number;
  minQty: number;
  maxQty: number;
  rawShortageStockQty: number;
  suggestedPurchaseQty: number;
  suggestedStockQty: number;
  unitPriceCents: number;
  estimatedCostCents: number;
  daysOfStockRemaining: number | null;
  preferredSupplierId: string | null;
  preferredSupplierName: string | null;
}

export interface ReorderSupplierGroupDto {
  supplierId: string;
  supplierName: string;
  phone: string | null;
  email: string | null;
  leadDays: number;
  paymentDays: number;
  isUnassigned: boolean;
  items: ReorderSuggestionDto[];
  totalEstimatedCostCents: number;
  urgentCount: number;
}

export interface ReorderSummaryDto {
  evaluatedCount: number;
  totalEstimatedCostCents: number;
  countsByUrgency: Record<ReorderUrgency, number>;
}

export interface PurchaseOrderLineDto {
  id: string;
  itemId: string;
  itemName: string;
  itemSku: string | null;
  stockUomSymbol: string;
  purchaseUomId: string;
  purchaseUomSymbol: string;
  orderedQty: number;
  receivedQty: number;
  remainingQty: number;
  unitPriceCents: number;
  taxRateBps: number;
  lineSubtotalCents: number;
}

export interface GoodsReceiptSummaryDto {
  id: string;
  receiptNumber: string;
  deliveryNoteRef: string | null;
  destZoneName: string;
  receivedAt: string;
  receivedByName: string;
  lineCount: number;
}

export interface PurchaseOrderDto {
  id: string;
  orderNumber: string;
  supplierId: string;
  supplierName: string;
  supplierPhone: string | null;
  supplierEmail: string | null;
  vendorRef: string | null;
  state: PurchaseOrderState;
  expectedAt: string | null;
  sentAt: string | null;
  confirmedAt: string | null;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  notes: string | null;
  createdByName: string;
  createdAt: string;
  lines: PurchaseOrderLineDto[];
  goodsReceipts: GoodsReceiptSummaryDto[];
}

export interface PurchasingWorkspaceData {
  activeLocation: {
    id: string;
    name: string;
    timezone: string;
  };
  canManagePurchasing: boolean;
  canReceiveGoods: boolean;
  uoms: PurchasingUomDto[];
  internalZones: PurchasingZoneDto[];
  items: PurchasingItemOptionDto[];
  suppliers: SupplierDto[];
  reorderGroups: ReorderSupplierGroupDto[];
  reorderSummary: ReorderSummaryDto;
  purchaseOrders: PurchaseOrderDto[];
}

const qtyFormatter = new Intl.NumberFormat("es-MX", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 3,
});

const dateFormatter = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeStyle: "short",
});

const shortDateFormatter = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
});

export function formatQty(value: number, symbol?: string): string {
  const formatted = qtyFormatter.format(value);
  return symbol ? `${formatted} ${symbol}` : formatted;
}

export function formatDateTimeMx(iso: string | null): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? "—" : dateFormatter.format(parsed);
}

export function formatDateMx(iso: string | null): string {
  if (!iso) return "Sin fecha";
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime())
    ? "Sin fecha"
    : shortDateFormatter.format(parsed);
}
