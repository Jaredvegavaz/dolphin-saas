export type KdsTrafficLevel = "green" | "yellow" | "red" | "done";
export type KdsOrderTrafficLevel = "green" | "yellow" | "red";
export type KdsChannelBadgeType =
  | "dine_in"
  | "pickup"
  | "delivery"
  | "rappi"
  | "uber"
  | "didi";

export type KdsHistoryLifecycleCode =
  | "RECALLED_ACTIVE"
  | "READY_WAITING"
  | "WAITER_CLAIMED"
  | "PHYSICALLY_PICKED_UP"
  | "DELIVERED"
  | "CANCELLED";

export interface KdsHistoryLifecycleState {
  code: KdsHistoryLifecycleCode;
  label: string;
}

export interface KdsItemTimerState {
  elapsedSeconds: number;
  targetMinutes: number;
  targetSeconds: number;
  excessSeconds: number;
  isOverTarget: boolean;
  ratio: number;
  level: KdsTrafficLevel;
}

export interface KdsOrderTimerState {
  elapsedSeconds: number;
  targetMinutes: number;
  targetSeconds: number;
  excessSeconds: number;
  isOverTarget: boolean;
  maxRatio: number;
  level: KdsOrderTrafficLevel;
}

export interface KdsOrderCompletionProgress {
  completedUnits: number;
  totalUnits: number;
  completedProducts: number;
  totalProducts: number;
  isAllCompleted: boolean;
  hasStartedAnyUnit: boolean;
}

export interface KdsPriorityAlert {
  orderId: string;
  orderNumber: number;
  displayTitle: string;
  affectedDishSummary: string;
  pendingUnitsCount: number;
  elapsedSeconds: number;
  targetMinutes: number;
  targetSeconds: number;
  excessSeconds: number;
  level: KdsOrderTrafficLevel;
  isInPreparation: boolean;
  reasonLabel: string;
}

export interface KdsWhatToCookNowResult {
  headline: string;
  subtext: string;
  priorityOrderId: string | null;
  isLate: boolean;
  alerts: KdsPriorityAlert[];
}

export interface KdsPendingDishTotal {
  name: string;
  quantity: number;
  orderIds: string[];
}

export interface KdsPendingWorkloadSummary {
  pendingOrdersCount: number;
  pendingUnitsCount: number;
  dishTotals: KdsPendingDishTotal[];
}

export interface KdsWaiterAndChannelInfo {
  displayTitle: string;
  channelLabel: string;
  channelBadgeType: KdsChannelBadgeType;
  waiterName: string | null;
  canPingWaiter: boolean;
}

export type KdsModifierMetadata = string | ReadonlyArray<{ name: string }> | null | undefined;

export interface KdsPrepTargetMetadata {
  defaultMinutes?: number;
  categoryTargets?: Readonly<Record<string, number>>;
}

export interface KdsRuleOrderItemInput {
  id?: string;
  name: string;
  categoryName?: string | null;
  quantity?: number;
  notes?: string | null;
  selectedModifiers?: KdsModifierMetadata;
  prepTimeMinutes?: number | null;
  isReady?: boolean | null;
  completedQuantity?: number | null;
}

export interface KdsRuleOrderInput {
  id: string;
  orderNumber: number;
  type?: "DINE_IN" | "PICKUP" | "DELIVERY" | string;
  tableNumber?: string | null;
  customerName?: string | null;
  notes?: string | null;
  status: string;
  paymentMethod?: string | null;
  allergyAckAt?: string | Date | null;
  createdAt: string | Date;
  readyAt?: string | Date | null;
  claimedAt?: string | Date | null;
  pickedUpAt?: string | Date | null;
  deliveredAt?: string | Date | null;
  recalledAt?: string | Date | null;
  items: readonly KdsRuleOrderItemInput[];
  createdBy?: { id?: string; name: string } | null;
  account?: {
    id?: string;
    openedById?: string | null;
    table?: { id?: string; name: string } | null;
  } | null;
}

export interface KdsAllergyGateResult {
  allowed: boolean;
  hasAllergies: boolean;
  isAcknowledged: boolean;
  alerts: string[];
  reason?: string;
}
