import type { EmployeePosRole } from "@dolphin/db";
import type { OrderAllowanceDto } from "@/lib/order-controls";
import type {
  FloorPlanFloorDto,
  KdsItemStatusDto,
  KdsStatusDto,
  PosCatalogCategoryDto,
  PosCatalogItemDto,
  PosCourseTemplateDto,
  PosOrderDetailDto,
  PosServiceTypeDto,
  TableStatusDto,
  TaxZoneDto,
} from "@/components/pos/types";

export type WaiterActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export interface WaiterOperatorDto {
  employeeId: string;
  fullName: string;
  posRole: EmployeePosRole;
  badgeCode: string | null;
}

export interface WaiterPermissionsDto {
  canTakeOrders: boolean;
  canSettlePayments: boolean;
  allowance: OrderAllowanceDto;
  canAccessKitchenOnly: boolean;
}

export interface WaiterTableDto {
  id: string;
  floorId: string;
  name: string;
  tableNumber: number;
  seats: number;
  parentTableId: string | null;
  parentTableName: string | null;
  status: TableStatusDto;
  mergedChildCount: number;
  activeOrderId: string | null;
  activeOrderNumber: string | null;
  guestCount: number;
  activeTotalCents: number;
  billRequested: boolean;
  openedAtIso: string | null;
  kdsStatus: KdsStatusDto | null;
  readyItemsCount: number;
  readyAtIso: string | null;
  hasReadyItems: boolean;
  hasAllergy: boolean;
  unsentDeltaCount: number;
  waiterName: string | null;
}

export interface WaiterReadyOrderItemDto {
  id: string;
  productNameSnapshot: string;
  qty: number;
  modifiersText: string | null;
  kitchenNote: string | null;
  kdsItemStatus: KdsItemStatusDto;
}

export interface WaiterReadyOrderDto {
  id: string;
  orderNumber: string;
  dailyFolio: number;
  ticketCode: string;
  serviceType: PosServiceTypeDto;
  tableId: string | null;
  tableName: string | null;
  operatorName: string | null;
  guestCount: number;
  readyAtIso: string | null;
  claimedAtIso: string | null;
  claimedByName: string | null;
  hasAllergy: boolean;
  kdsStatus: KdsStatusDto;
  items: WaiterReadyOrderItemDto[];
}

export interface WaiterKitchenMessageDto {
  id: string;
  orderId: string | null;
  tableName: string | null;
  message: string;
  status: "ACTIVE" | "DISMISSED";
  sentByName: string;
  createdAtIso: string;
  dismissedAtIso: string | null;
}

export interface WaiterSnapshotDto {
  floors: FloorPlanFloorDto[];
  tables: WaiterTableDto[];
  readyOrders: WaiterReadyOrderDto[];
  kitchenMessages: WaiterKitchenMessageDto[];
  operator: WaiterOperatorDto | null;
  userName: string;
  permissions: WaiterPermissionsDto;
  serverTimeIso: string;
}

export interface WaiterBootstrapDto extends WaiterSnapshotDto {
  locationId: string;
  locationName: string;
  timezone: string;
  taxZone: TaxZoneDto;
  categories: PosCatalogCategoryDto[];
  items: PosCatalogItemDto[];
  courseTemplates: PosCourseTemplateDto[];
  activeOrder: PosOrderDetailDto | null;
}
