import { z } from "zod";
import type { EmployeePosRole, MemberRole } from "@dolphin/db";
import {
  createMemoryStorageAdapter,
  OfflineMutationQueue,
  type QueuedMutation,
  type StorageAdapter,
} from "@dolphin/domain";

const nonEmptyId = (label = "ID requerido") => z.string().trim().min(1, label);

export const waiterModifierSelectionSchema = z.object({
  groupId: nonEmptyId("Grupo de opciones requerido"),
  optionId: nonEmptyId("Elige una opción"),
  customText: z.string().trim().max(120).optional(),
});

export const waiterComboSelectionSchema = z.object({
  groupId: nonEmptyId("Grupo de combo requerido"),
  comboItemId: nonEmptyId("Elemento de combo requerido"),
  menuItemId: nonEmptyId("Platillo de combo requerido"),
  selectedModifiers: z.array(waiterModifierSelectionSchema).default([]),
});

export const openWaiterTableSchema = z.object({
  tableId: nonEmptyId("Mesa requerida"),
  guestCount: z
    .number()
    .int("La cantidad de comensales debe ser entera")
    .min(1, "Debe haber al menos 1 comensal")
    .max(50, "Máximo 50 comensales por mesa")
    .default(2),
  clientUuid: nonEmptyId("UUID inválido").optional(),
});

export const waiterRoundLineSchema = z.object({
  clientLineUuid: nonEmptyId("UUID de línea requerido"),
  menuItemId: nonEmptyId("Platillo requerido"),
  variantId: nonEmptyId("Variante inválida").nullable().optional(),
  orderCourseId: nonEmptyId("Tiempo inválido").nullable().optional(),
  qty: z
    .number()
    .finite()
    .positive("La cantidad debe ser mayor a cero")
    .max(999, "Máximo 999 unidades por línea"),
  selectedModifiers: z.array(waiterModifierSelectionSchema).default([]),
  comboSelections: z.array(waiterComboSelectionSchema).default([]),
  kitchenNote: z.string().trim().max(240).nullable().optional(),
  customerNote: z.string().trim().max(240).nullable().optional(),
});

export const submitWaiterRoundSchema = z.object({
  clientRoundUuid: nonEmptyId("UUID de ronda requerido"),
  orderId: nonEmptyId("Falta el pedido"),
  lines: z
    .array(waiterRoundLineSchema)
    .min(1, "Agrega al menos un platillo antes de enviar a cocina")
    .max(80, "Demasiados platillos en una sola ronda"),
  orderKitchenNote: z.string().trim().max(300).nullable().optional(),
  hasAllergy: z.boolean().optional(),
});

export const fireWaiterCourseSchema = z.object({
  orderId: nonEmptyId("Falta el pedido"),
  courseId: nonEmptyId("Tiempo requerido"),
});

export const claimReadyOrderSchema = z.object({
  orderId: nonEmptyId("Falta el pedido"),
});

export const requestWaiterBillSchema = z.object({
  orderId: nonEmptyId("Falta el pedido"),
});

export const sendKitchenMessageSchema = z.object({
  orderId: nonEmptyId("Pedido inválido").nullable().optional(),
  tableName: z.string().trim().max(60).nullable().optional(),
  message: z
    .string()
    .trim()
    .min(2, "Escribe un mensaje de al menos 2 caracteres")
    .max(200, "El aviso no debe exceder 200 caracteres"),
});

/** Whether this person may work with tables at all. The server always decides. */
export function evaluateWaiterPermission(permissions: { canTakeOrders: boolean }): {
  allowed: boolean;
  reason?: string;
} {
  if (permissions.canTakeOrders) return { allowed: true };
  return {
    allowed: false,
    reason: "Tu puesto no permite operar mesas ni tomar pedidos.",
  };
}

/** Resolves PosOrderSource strictly from server-verified operator/member role. */
export function resolveServerOrderSource(
  operatorPosRole: EmployeePosRole | null,
  memberRole: MemberRole,
): "WAITER" | "POS" {
  if (operatorPosRole) {
    return operatorPosRole === "SUPERVISED" ? "WAITER" : "POS";
  }
  return memberRole === "waiter" ? "WAITER" : "POS";
}

export const WAITER_OFFLINE_STORAGE_KEY = "dolphin_waiter_offline_rounds_v1";
export type WaiterOfflineActionType = "SUBMIT_WAITER_ROUND";

export interface WaiterOfflineRoundLineSummary {
  name: string;
  qty: number;
  subtotalCents: number;
  kitchenNote: string | null;
}

export interface WaiterOfflineRoundPayload {
  input: SubmitWaiterRoundInput;
  tableName: string;
  lineSummaries: WaiterOfflineRoundLineSummary[];
  createdAtIso: string;
}

function getBrowserLocalStorageAdapter(): StorageAdapter {
  if (typeof window === "undefined") {
    return createMemoryStorageAdapter();
  }
  try {
    const storage = window.localStorage;
    return {
      getItem: (key) => {
        try {
          return storage.getItem(key);
        } catch {
          return null;
        }
      },
      setItem: (key, value) => {
        try {
          storage.setItem(key, value);
        } catch {
          // Ignore storage quota errors
        }
      },
      removeItem: (key) => {
        try {
          storage.removeItem(key);
        } catch {
          // Ignore storage errors
        }
      },
    };
  } catch {
    return createMemoryStorageAdapter();
  }
}

export function createWaiterOfflineQueue(
  storage: StorageAdapter = getBrowserLocalStorageAdapter(),
): OfflineMutationQueue<WaiterOfflineActionType, WaiterOfflineRoundPayload> {
  return new OfflineMutationQueue<WaiterOfflineActionType, WaiterOfflineRoundPayload>({
    storage,
    storageKey: WAITER_OFFLINE_STORAGE_KEY,
  });
}

export function countPendingOfflineRoundsForOrder(
  queue: ReadonlyArray<QueuedMutation<WaiterOfflineActionType, WaiterOfflineRoundPayload>>,
  orderId: string,
): number {
  return queue.filter((m) => m.entityId === orderId).length;
}

export function getPendingOfflineLinesForOrder(
  queue: ReadonlyArray<QueuedMutation<WaiterOfflineActionType, WaiterOfflineRoundPayload>>,
  orderId: string,
): Array<WaiterOfflineRoundLineSummary & { roundUuid: string; createdAtIso: string }> {
  const out: Array<WaiterOfflineRoundLineSummary & { roundUuid: string; createdAtIso: string }> = [];
  for (const mut of queue) {
    if (mut.entityId !== orderId) continue;
    for (const summary of mut.payload.lineSummaries) {
      out.push({
        ...summary,
        roundUuid: mut.idempotencyKey,
        createdAtIso: mut.payload.createdAtIso,
      });
    }
  }
  return out;
}

export type OpenWaiterTableInput = z.infer<typeof openWaiterTableSchema>;
export type WaiterRoundLineInput = z.infer<typeof waiterRoundLineSchema>;
export type SubmitWaiterRoundInput = z.infer<typeof submitWaiterRoundSchema>;
export type FireWaiterCourseInput = z.infer<typeof fireWaiterCourseSchema>;
export type ClaimReadyOrderInput = z.infer<typeof claimReadyOrderSchema>;
export type RequestWaiterBillInput = z.infer<typeof requestWaiterBillSchema>;
export type SendKitchenMessageInput = z.infer<typeof sendKitchenMessageSchema>;
