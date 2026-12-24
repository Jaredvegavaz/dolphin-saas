export type KdsOfflineActionType =
  | "kds_bump_ready"
  | "kds_start_prep"
  | "kds_recall"
  | "kds_ack_allergy"
  | "kds_toggle_item"
  | "kds_update_item_units"
  | "kds_ack_modification"
  | "kds_mark_picked_up";

export interface KdsOrderItemSnapshot {
  id: string;
  name?: string;
  quantity?: number;
  isReady?: boolean;
  completedQuantity?: number;
}

export interface KdsOrderSnapshot {
  id: string;
  orderNumber: number;
  status: string;
  createdAt?: string;
  updatedAt?: string;
  readyAt?: string | null;
  recalledAt?: string | null;
  recallReason?: string | null;
  allergyAckAt?: string | null;
  kdsModifiedAt?: string | null;
  kdsModificationNote?: string | null;
  claimedById?: string | null;
  claimedByName?: string | null;
  claimedAt?: string | null;
  pickedUpById?: string | null;
  pickedUpByName?: string | null;
  pickedUpAt?: string | null;
  items: KdsOrderItemSnapshot[];
}

/** Kitchens act on their own dishes; without `lineIds` the action covers the whole order. */
function isTargetItem(payload: Readonly<Record<string, unknown>>, itemId: string): boolean {
  return !Array.isArray(payload.lineIds) || payload.lineIds.includes(itemId);
}

export function applyOptimisticKdsMutation<T extends KdsOrderSnapshot>(
  order: T,
  action: KdsOfflineActionType,
  payload: Readonly<Record<string, unknown>> = {},
  nowIso: string = new Date().toISOString()
): T {
  switch (action) {
    case "kds_bump_ready": {
      const items = order.items.map((item) =>
        isTargetItem(payload, item.id)
          ? {
              ...item,
              isReady: true,
              ...(item.completedQuantity !== undefined
                ? { completedQuantity: Math.max(1, item.quantity ?? 1) }
                : {}),
            }
          : item
      );
      if (!items.every((item) => item.isReady)) {
        return { ...order, status: "PREPARING", items };
      }
      return { ...order, status: "READY", readyAt: nowIso, kdsModificationNote: null, items };
    }

    case "kds_start_prep":
      return {
        ...order,
        status:
          order.status === "NEW" || order.status === "ACCEPTED" ? "PREPARING" : order.status,
      };

    case "kds_recall":
      return {
        ...order,
        status: "PREPARING",
        recalledAt: nowIso,
        ...(order.recallReason !== undefined || payload.reason !== undefined
          ? {
              recallReason:
                typeof payload.reason === "string" ? payload.reason : (order.recallReason ?? null),
            }
          : {}),
        readyAt: null,
        claimedById: null,
        claimedByName: null,
        claimedAt: null,
        ...(order.pickedUpById !== undefined ? { pickedUpById: null } : {}),
        ...(order.pickedUpByName !== undefined ? { pickedUpByName: null } : {}),
        ...(order.pickedUpAt !== undefined ? { pickedUpAt: null } : {}),
        items: order.items.map((item) =>
          isTargetItem(payload, item.id)
            ? {
                ...item,
                isReady: false,
                ...(item.completedQuantity !== undefined ? { completedQuantity: 0 } : {}),
              }
            : item
        ),
      };

    case "kds_ack_allergy":
      return {
        ...order,
        allergyAckAt: nowIso,
      };

    case "kds_toggle_item": {
      const targetItemId = typeof payload.itemId === "string" ? payload.itemId : "";
      const nextIsReady = Boolean(payload.isReady);
      return {
        ...order,
        items: order.items.map((item) => {
          if (item.id !== targetItemId) return item;
          const maxQty = Math.max(1, item.quantity ?? 1);
          return {
            ...item,
            isReady: nextIsReady,
            ...(item.completedQuantity !== undefined
              ? { completedQuantity: nextIsReady ? maxQty : 0 }
              : {}),
          };
        }),
      };
    }

    case "kds_update_item_units": {
      const targetItemId = typeof payload.itemId === "string" ? payload.itemId : "";
      const rawQty =
        typeof payload.completedQuantity === "number" ? payload.completedQuantity : 0;
      return {
        ...order,
        items: order.items.map((item) => {
          if (item.id !== targetItemId) return item;
          const maxQty = Math.max(1, item.quantity ?? 1);
          const clamped = Math.max(0, Math.min(maxQty, Math.floor(rawQty)));
          return {
            ...item,
            completedQuantity: clamped,
            isReady: clamped >= maxQty,
          };
        }),
      };
    }

    case "kds_ack_modification":
      return {
        ...order,
        kdsModificationNote: null,
      };

    case "kds_mark_picked_up":
      return {
        ...order,
        pickedUpAt: nowIso,
        pickedUpByName:
          typeof payload.pickedUpByName === "string"
            ? payload.pickedUpByName
            : order.claimedByName || "Personal",
      };
  }
}
