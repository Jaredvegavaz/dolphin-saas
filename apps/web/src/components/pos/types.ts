import type { OrderTimelineStep } from "@/lib/order-timeline";
import { describeElapsed } from "@/lib/elapsed";
import type { OrderAllowanceDto } from "@/lib/order-controls";

export type PosActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

export type PosServiceTypeDto = "DINE_IN" | "TAKEOUT" | "DELIVERY";
export type PosOrderStateDto = "DRAFT" | "PAID" | "POSTED" | "CANCELLED";
export type PosOrderSourceDto = "POS" | "WAITER" | "MOBILE_QR" | "STOREFRONT" | "DELIVERY_APP";
export type KdsStatusDto = "PENDING" | "IN_PREP" | "READY" | "DELIVERED";
export type KdsItemStatusDto = "PENDING" | "IN_PREP" | "READY" | "DELIVERED" | "CANCELLED";
export type PaymentMethodBucketDto =
  | "CASH"
  | "CARD"
  | "TRANSFER"
  | "WALLET_MP"
  | "DELIVERY_PLATFORM_PREPAID"
  | "DELIVERY_PLATFORM_CASH";
export type TableShapeDto = "rect" | "circle";
export type TableStatusDto = "FREE" | "OCCUPIED" | "BILL_REQUESTED" | "MERGED";
export type PosTerminalModeDto = "RESTAURANT" | "BAR" | "COUNTER" | "KIOSK";
export type PosSessionStateDto = "OPENING_CONTROL" | "OPENED" | "CLOSING_CONTROL" | "CLOSED";
export type OrderPaymentStatusDto = "PENDING" | "DONE" | "FAILED" | "CANCELLED";
export type PrintJobTypeDto = "KITCHEN_DELTA" | "PRE_BILL" | "CUSTOMER_RECEIPT" | "SHIFT_CLOSE";
export type PrintJobStatusDto = "PENDING" | "CLAIMED" | "PRINTED" | "FAILED";
export type TaxZoneDto = "GENERAL_16" | "BORDER_8";

export interface FloorPlanFloorDto {
  id: string;
  name: string;
  sequence: number;
  width: number;
  height: number;
}
export interface FloorPlanTableDto {
  id: string;
  floorId: string;
  name: string;
  tableNumber: number;
  seats: number;
  parentTableId: string | null;
  parentTableName: string | null;
  posX: number;
  posY: number;
  width: number;
  height: number;
  shape: TableShapeDto;
  status: TableStatusDto;
  mergedChildCount: number;
  activeOrderId: string | null;
  activeOrderNumber: string | null;
  guestCount: number;
  activeTotalCents: number;
  billRequested: boolean;
  openedAtIso: string | null;
  unsentDeltaCount: number;
  hasAllergy: boolean;
}
export interface FloorPlanPermissionsDto {
  canManageLayout: boolean;
  canTakeOrders: boolean;
}
export interface FloorPlanBootstrap {
  locationId: string;
  locationName: string;
  timezone: string;
  taxZone: TaxZoneDto;
  floors: FloorPlanFloorDto[];
  tables: FloorPlanTableDto[];
  permissions: FloorPlanPermissionsDto;
}

export interface PosModifierOptionDto {
  id: string;
  name: string;
  priceExtraCents: number;
  excludedOptionIds: string[];
  sequence: number;
}
export interface PosModifierGroupDto {
  id: string;
  name: string;
  selectionType: "SINGLE" | "MULTI";
  minSelect: number;
  maxSelect: number;
  isRequired: boolean;
  sequence: number;
  options: PosModifierOptionDto[];
}
export interface PosVariantDto {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  priceCents: number;
}
export interface PosComboItemDto {
  id: string;
  itemId: string;
  name: string;
  extraPriceCents: number;
  snoozed: boolean;
  modifierGroups: PosModifierGroupDto[];
}
export interface PosComboGroupDto {
  id: string;
  name: string;
  basePriceCents: number;
  qtyFree: number;
  qtyMax: number;
  isUpsell: boolean;
  sequence: number;
  items: PosComboItemDto[];
}
export interface PosCatalogCategoryDto {
  id: string;
  name: string;
  parentId: string | null;
  sequence: number;
  colorToken: string | null;
  availableFromHour: number;
  availableUntilHour: number;
  defaultCourseTemplateId: string | null;
}
export interface PosCatalogItemDto {
  id: string;
  categoryId: string | null;
  name: string;
  description: string | null;
  sku: string | null;
  barcode: string | null;
  imageUrl: string | null;
  itemType: "CONSUMABLE" | "SERVICE" | "COMBO";
  basePriceCents: number;
  prepTimeMinutes: number;
  isFavorite: boolean;
  sequence: number;
  snoozed: boolean;
  snoozeReason: string | null;
  effectiveTaxRateLabel: string;
  hasMedicalAllergyWarning: boolean;
  allergenTags: string[];
  variants: PosVariantDto[];
  modifierGroups: PosModifierGroupDto[];
  comboGroups: PosComboGroupDto[];
}

export interface PosOrderCourseDto {
  id: string;
  name: string;
  index: number;
  fired: boolean;
  firedAtIso: string | null;
}
export interface PosOrderLineDto {
  id: string;
  uuid: string;
  menuItemId: string;
  variantId: string | null;
  orderCourseId: string | null;
  comboParentLineId: string | null;
  refundedOrderLineId: string | null;
  productNameSnapshot: string;
  qty: number;
  sentQty: number;
  unsentDeltaQty: number;
  completedQty: number;
  unitPriceCents: number;
  modifierExtraCents: number;
  discountBps: number;
  subtotalExclCents: number;
  taxCents: number;
  subtotalInclCents: number;
  modifiers: Array<{ optionId?: string; groupId?: string; name: string; priceExtraCents: number; customText?: string }>;
  taxBreakdown: Array<{ code?: string; name?: string; rateBps: number; amountCents: number }>;
  customerNote: string | null;
  kitchenNote: string | null;
  kdsItemStatus: KdsItemStatusDto;
  createdAtIso: string;
}
export interface PosOrderPaymentDto {
  id: string;
  paymentMethodId: string;
  paymentMethodName: string;
  bucket: PaymentMethodBucketDto;
  amountCents: number;
  tipCents: number;
  isChange: boolean;
  status: OrderPaymentStatusDto;
  reference: string | null;
  paidAtIso: string;
}
export interface PosPrintJobDto {
  id: string;
  jobType: PrintJobTypeDto;
  status: PrintJobStatusDto;
  payloadText: string;
  escposBase64: string | null;
  createdAtIso: string;
  printedAtIso: string | null;
}
export interface PosSplitChildSummaryDto {
  id: string;
  orderNumber: string;
  state: PosOrderStateDto;
  totalCents: number;
  paidCents: number;
}
export interface PosOrderDetailDto {
  id: string;
  uuid: string;
  orderNumber: string;
  dailyFolio: number;
  ticketCode: string;
  state: PosOrderStateDto;
  serviceType: PosServiceTypeDto;
  source: PosOrderSourceDto;
  tableId: string | null;
  tableName: string | null;
  guestCount: number;
  billRequested: boolean;
  operatorEmployeeId: string | null;
  operatorName: string | null;
  customerName: string | null;
  customerPhone: string | null;
  pricelistId: string | null;
  pricelistName: string | null;
  isRefund: boolean;
  refundedOrderId: string | null;
  splitParentOrderId: string | null;
  subtotalExclCents: number;
  taxCents: number;
  discountCents: number;
  tipCents: number;
  roundingDiffCents: number;
  totalCents: number;
  paidCents: number;
  changeCents: number;
  customerNote: string | null;
  kitchenNote: string | null;
  hasAllergy: boolean;
  kdsStatus: KdsStatusDto;
  createdAtIso: string;
  paidAtIso: string | null;
  courses: PosOrderCourseDto[];
  lines: PosOrderLineDto[];
  payments: PosOrderPaymentDto[];
  printJobs: PosPrintJobDto[];
  splitChildren: PosSplitChildSummaryDto[];
}

export interface PosPricelistDto { id: string; name: string; isDefault: boolean }
export interface PosPaymentMethodDto {
  id: string;
  name: string;
  bucket: PaymentMethodBucketDto;
  satFormaPagoCode: string;
  opensCashDrawer: boolean;
  sequence: number;
}
export interface PosTerminalSummaryDto {
  id: string;
  name: string;
  mode: PosTerminalModeDto;
  cashControlEnabled: boolean;
  roundingIncrementCents: number;
  onlyRoundCashMethod: boolean;
  tipPresetBps: number[];
  defaultPricelistId: string | null;
}
export interface PosSessionSummaryDto {
  id: string;
  code: string;
  state: PosSessionStateDto;
  openedAtIso: string;
  openingCashCents: number;
  expectedCashCents: number;
}
export interface PosCourseTemplateDto { id: string; name: string; sequence: number }
export interface PosPermissionsDto {
  canTakeOrders: boolean;
  canSettlePayments: boolean;
  canManageCatalog: boolean;
  allowance: OrderAllowanceDto;
}
export interface OpenAccountDto {
  id: string;
  orderNumber: string;
  dailyFolio: number;
  createdAtIso: string;
  serviceType: PosServiceTypeDto;
  tableName: string | null;
  customerName: string | null;
  /** What is left to charge. */
  pendingCents: number;
}

export interface PosWorkspaceBootstrap {
  locationId: string;
  locationName: string;
  timezone: string;
  taxZone: TaxZoneDto;
  tables: FloorPlanTableDto[];
  pricelists: PosPricelistDto[];
  paymentMethods: PosPaymentMethodDto[];
  categories: PosCatalogCategoryDto[];
  items: PosCatalogItemDto[];
  courseTemplates: PosCourseTemplateDto[];
  terminal: PosTerminalSummaryDto | null;
  activeSession: PosSessionSummaryDto | null;
  activeOrder: PosOrderDetailDto | null;
  openAccounts: OpenAccountDto[];
  /** False when a price list changes what the menu says, and only the server can work it out. */
  menuPricesApply: boolean;
  permissions: PosPermissionsDto;
  activeOperatorName: string | null;
}

export interface OrdersBoardRowDto {
  id: string;
  orderNumber: string;
  dailyFolio: number;
  ticketCode: string;
  state: PosOrderStateDto;
  serviceType: PosServiceTypeDto;
  source: PosOrderSourceDto;
  tableId: string | null;
  tableName: string | null;
  guestCount: number;
  operatorName: string | null;
  customerName: string | null;
  isRefund: boolean;
  refundedOrderId: string | null;
  splitParentOrderId: string | null;
  subtotalExclCents: number;
  taxCents: number;
  discountCents: number;
  tipCents: number;
  totalCents: number;
  paidCents: number;
  hasAllergy: boolean;
  billRequested: boolean;
  kdsStatus: KdsStatusDto;
  createdAtIso: string;
  paidAtIso: string | null;
  itemCount: number;
  refundableItemCount: number;
}
export interface OrderDetailDrawerDto {
  order: PosOrderDetailDto;
  receiptText: string;
  timeline: OrderTimelineStep[];
  refundableLines: Array<{ lineId: string; productNameSnapshot: string; originalQty: number; remainingQty: number; unitTotalInclCents: number }>;
}
export interface OrdersBoardBootstrap {
  locationId: string;
  locationName: string;
  timezone: string;
  orders: OrdersBoardRowDto[];
  paymentMethods: PosPaymentMethodDto[];
  permissions: PosPermissionsDto;
}

const mxnFormatter = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });

/** Formats integer cents as MXN currency string (es-MX). */
export function formatMxn(cents: number): string {
  return mxnFormatter.format((Number.isFinite(cents) ? cents : 0) / 100);
}

/** Price on a menu button: cents only when there are any. */
export function formatMenuPrice(cents: number): string {
  return cents % 100 === 0 ? formatMxn(cents).replace(/\.00$/, "") : formatMxn(cents);
}
/** Parses a MXN pesos string (e.g. "$1,250.50") into integer cents; invalid/negative inputs return 0. */
export function parsePesosInputToCents(raw: string): number {
  const cleaned = raw.trim().replace(/[$,\s]/g, "");
  if (!cleaned || !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(cleaned)) return 0;
  const parts = cleaned.split(".");
  const whole = Number.parseInt((parts[0] ?? "") || "0", 10);
  const fracRaw = parts[1] ?? "";
  const frac = Number.parseInt(`${fracRaw}00`.slice(0, 2), 10);
  const roundUp = fracRaw.length > 2 && Number.parseInt(fracRaw[2] ?? "0", 10) >= 5 ? 1 : 0;
  const cents = whole * 100 + frac + roundUp;
  return Number.isSafeInteger(cents) && cents >= 0 ? cents : 0;
}
/** Formats elapsed duration since `iso` as compact minutes or hours+minutes (e.g. "14m", "1h 25m"). */
export function formatElapsedDuration(iso: string, nowMs = Date.now()): string {
  return describeElapsed(iso, nowMs) || "0 min";
}
