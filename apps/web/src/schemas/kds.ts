import { z } from "zod";

const nonEmptyId = (label = "ID requerido") =>
  z.string().trim().min(1, label);

/** The kitchen whose screen sent the action; missing from the screen that shows all of them. */
const stationIdSchema = z.string().trim().min(1).max(64).optional();

/** Dishes the cook had on screen; without them the action covers the whole order. */
const lineIdsSchema = z.array(nonEmptyId("Platillo requerido")).min(1).max(200).optional();

/** Name tapped after "¿Quién lo hizo?"; missing when the whole team did it. */
const cookIdSchema = z.string().trim().min(1).max(64).optional();

export const kdsOrderActionBaseSchema = z.object({
  orderId: nonEmptyId("Falta el pedido"),
});

export const kdsStartPrepSchema = kdsOrderActionBaseSchema.extend({
  lineIds: lineIdsSchema,
  stationId: stationIdSchema,
});

export const kdsTakeDishesSchema = kdsOrderActionBaseSchema.extend({
  lineIds: z.array(nonEmptyId("Platillo requerido")).min(1).max(200),
  stationId: stationIdSchema,
  /** TAKE_OVER also takes what someone else already has; RELEASE gives back one's own. */
  intent: z.enum(["TAKE", "TAKE_OVER", "RELEASE"]),
});

export const kdsAssignDishSchema = kdsOrderActionBaseSchema.extend({
  lineId: nonEmptyId("Platillo requerido"),
  employeeId: nonEmptyId("Elige quién lo hará"),
  stationId: stationIdSchema,
});

export const kdsUpdateItemProgressSchema = z
  .object({
    orderId: nonEmptyId("Falta el pedido"),
    orderLineId: nonEmptyId("Platillo requerido"),
    incrementBy: z.number().int().min(1).max(50).optional(),
    targetCompletedQty: z.number().int().min(0).max(500).optional(),
    stationId: stationIdSchema,
    cookId: cookIdSchema,
  })
  .refine(
    (v) => v.incrementBy !== undefined || v.targetCompletedQty !== undefined,
    {
      message: "Indica el avance o la cantidad completada del platillo",
      path: ["incrementBy"],
    },
  );

export const kdsAckAllergySchema = kdsOrderActionBaseSchema.extend({
  note: z.string().trim().max(240).optional(),
});

export const kdsBumpReadySchema = kdsOrderActionBaseSchema.extend({
  lineIds: lineIdsSchema,
  stationId: stationIdSchema,
  cookId: cookIdSchema,
});

export const kdsPingWaiterSchema = kdsOrderActionBaseSchema.extend({
  stationId: stationIdSchema,
  message: z.string().trim().max(240).optional(),
});

export const kdsRecallOrderSchema = kdsOrderActionBaseSchema.extend({
  lineIds: lineIdsSchema,
  stationId: stationIdSchema,
  reason: z.string().trim().max(240).optional(),
});

export const kdsMarkDeliveredSchema = kdsOrderActionBaseSchema.extend({
  stationId: stationIdSchema,
});

export const kdsDismissMessageSchema = z.object({
  messageId: nonEmptyId("Mensaje requerido"),
});

export const kdsHistoryQuerySchema = z.object({
  hoursBack: z.number().int().min(1).max(72).default(24),
  limit: z.number().int().min(1).max(200).default(100),
});

export type KdsStartPrepInput = z.infer<typeof kdsStartPrepSchema>;
export type KdsTakeDishesInput = z.infer<typeof kdsTakeDishesSchema>;
export type KdsAssignDishInput = z.infer<typeof kdsAssignDishSchema>;
export type KdsUpdateItemProgressInput = z.infer<
  typeof kdsUpdateItemProgressSchema
>;
export type KdsAckAllergyInput = z.infer<typeof kdsAckAllergySchema>;
export type KdsBumpReadyInput = z.infer<typeof kdsBumpReadySchema>;
export type KdsPingWaiterInput = z.infer<typeof kdsPingWaiterSchema>;
export type KdsRecallOrderInput = z.infer<typeof kdsRecallOrderSchema>;
export type KdsMarkDeliveredInput = z.infer<typeof kdsMarkDeliveredSchema>;
export type KdsDismissMessageInput = z.infer<typeof kdsDismissMessageSchema>;
export type KdsHistoryQueryInput = z.infer<typeof kdsHistoryQuerySchema>;

export function mapPrismaKdsStatusToDomain(
  status: "PENDING" | "IN_PREP" | "READY" | "DELIVERED",
  orderState?: "DRAFT" | "PAID" | "POSTED" | "CANCELLED",
): string {
  if (orderState === "CANCELLED") {
    return "CANCELLED";
  }
  switch (status) {
    case "PENDING":
      return "NEW";
    case "IN_PREP":
      return "PREPARING";
    case "READY":
      return "READY";
    case "DELIVERED":
      return "DELIVERED";
  }
}

export function formatKdsDurationMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins < 10 ? "0" : ""}${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

export interface KdsShiftSummarySample {
  kdsStatus: "PENDING" | "IN_PREP" | "READY" | "DELIVERED";
  createdAtIso: string;
  prepStartedAtIso: string | null;
  readyAtIso: string | null;
  targetMinutes: number;
}

export interface KdsShiftSummaryStats {
  completedTickets: number;
  deliveredTickets: number;
  averagePrepMinutes: number;
  onTimeCount: number;
  lateCount: number;
  onTimePercent: number;
}

export function computeKdsShiftStats(
  samples: readonly KdsShiftSummarySample[],
): KdsShiftSummaryStats {
  const completed = samples.filter(
    (s) => s.kdsStatus === "READY" || s.kdsStatus === "DELIVERED",
  );
  const deliveredTickets = completed.filter(
    (s) => s.kdsStatus === "DELIVERED",
  ).length;

  if (completed.length === 0) {
    return {
      completedTickets: 0,
      deliveredTickets: 0,
      averagePrepMinutes: 0,
      onTimeCount: 0,
      lateCount: 0,
      onTimePercent: 100,
    };
  }

  let totalPrepMinutes = 0;
  let countedForAverage = 0;
  let onTimeCount = 0;
  let lateCount = 0;

  for (const ticket of completed) {
    const endMs = ticket.readyAtIso ? Date.parse(ticket.readyAtIso) : Number.NaN;
    const startMs = Date.parse(ticket.prepStartedAtIso ?? ticket.createdAtIso);

    if (Number.isFinite(endMs) && Number.isFinite(startMs)) {
      const durationMinutes = Math.max(0, (endMs - startMs) / 60_000);
      totalPrepMinutes += durationMinutes;
      countedForAverage += 1;
      if (durationMinutes <= Math.max(1, ticket.targetMinutes)) {
        onTimeCount += 1;
      } else {
        lateCount += 1;
      }
    } else {
      onTimeCount += 1;
    }
  }

  const averagePrepMinutes =
    countedForAverage > 0
      ? Math.round((totalPrepMinutes / countedForAverage) * 10) / 10
      : 0;
  const onTimePercent = Math.round((onTimeCount / completed.length) * 100);

  return {
    completedTickets: completed.length,
    deliveredTickets,
    averagePrepMinutes,
    onTimeCount,
    lateCount,
    onTimePercent,
  };
}
