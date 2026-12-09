import type {
  KdsEventType,
  KdsItemStatus,
  KdsStatus,
  MemberRole,
  PosOrderSource,
  PosOrderState,
  PosServiceType,
} from "@dolphin/db";
import type { ActiveOperator } from "@/lib/operator-pin";

export type KdsActionResult<T = { ticket: KdsTicketDto }> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export interface KdsStationDto {
  id: string;
  name: string;
  routedCategoryIds: string[];
}

export interface KdsTicketLineDto {
  id: string;
  menuItemId: string;
  categoryId: string | null;
  categoryName: string | null;
  comboParentLineId: string | null;
  productNameSnapshot: string;
  qty: number;
  completedQty: number;
  kdsItemStatus: KdsItemStatus;
  modifiers: string[];
  customerNote: string | null;
  kitchenNote: string | null;
  prepTimeMinutes: number;
  hasMedicalAllergyWarning: boolean;
  allergenTags: string[];
  courseName: string | null;
  courseFired: boolean | null;
}

export interface KdsTicketDto {
  id: string;
  orderNumber: string;
  dailyFolio: number;
  ticketCode: string;
  state: PosOrderState;
  serviceType: PosServiceType;
  source: PosOrderSource;
  tableId: string | null;
  tableName: string | null;
  tableNumber: number | null;
  guestCount: number;
  waiterName: string | null;
  customerName: string | null;
  customerNote: string | null;
  kitchenNote: string | null;
  hasAllergy: boolean;
  allergyAckAtIso: string | null;
  allergyAckByName: string | null;
  kdsStatus: KdsStatus;
  claimedByName: string | null;
  claimedAtIso: string | null;
  prepStartedAtIso: string | null;
  readyAtIso: string | null;
  deliveredAtIso: string | null;
  createdAtIso: string;
  updatedAtIso: string;
  stationNames: string[];
  lines: KdsTicketLineDto[];
}

export interface KdsKitchenMessageDto {
  id: string;
  orderId: string | null;
  tableName: string | null;
  message: string;
  sentByName: string;
  createdAtIso: string;
}

export interface KdsHistoryEventDto {
  id: string;
  orderId: string;
  orderNumber: string;
  dailyFolio: number;
  ticketCode: string;
  tableName: string | null;
  customerName: string | null;
  kdsStatus: KdsStatus;
  eventType: KdsEventType;
  actorName: string | null;
  stationName: string | null;
  payloadSummary: string | null;
  createdAtIso: string;
}

export interface KdsShiftSummaryDto {
  completedTickets: number;
  deliveredTickets: number;
  averagePrepMinutes: number;
  onTimeCount: number;
  lateCount: number;
  onTimePercent: number;
}

export interface KdsBoardBootstrap {
  organizationId: string;
  locationId: string;
  locationName: string;
  timezone: string;
  memberRole: MemberRole;
  operator: ActiveOperator | null;
  canOperate: boolean;
  stations: KdsStationDto[];
  tickets: KdsTicketDto[];
  messages: KdsKitchenMessageDto[];
  shiftSummary: KdsShiftSummaryDto;
  serverNowIso: string;
}
