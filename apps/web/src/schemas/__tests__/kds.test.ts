import { describe, expect, it } from "vitest";
import {
  computeWhatToCookNow,
  evaluateAllergyAckGate,
  hasMedicalAllergy,
} from "@dolphin/domain";
import {
  computeKdsShiftStats,
  formatKdsDurationMMSS,
  kdsAckAllergySchema,
  kdsBumpReadySchema,
  kdsDismissMessageSchema,
  kdsHistoryQuerySchema,
  kdsMarkDeliveredSchema,
  kdsPingWaiterSchema,
  kdsRecallOrderSchema,
  kdsStartPrepSchema,
  kdsUpdateItemProgressSchema,
  mapPrismaKdsStatusToDomain,
} from "../kds";

describe("KDS action Zod schemas", () => {
  it("validates order action base schemas and trims ids", () => {
    expect(kdsStartPrepSchema.parse({ orderId: "  ord_1  " })).toEqual({
      orderId: "ord_1",
    });
    expect(kdsStartPrepSchema.safeParse({ orderId: "   " }).success).toBe(false);
    expect(
      kdsAckAllergySchema.parse({
        orderId: "ord_1",
        note: "  Sin ajonjolí verificado  ",
      }),
    ).toEqual({
      orderId: "ord_1",
      note: "Sin ajonjolí verificado",
    });
    expect(kdsBumpReadySchema.safeParse({ orderId: "ord_1" }).success).toBe(true);
    expect(
      kdsPingWaiterSchema.parse({
        orderId: "ord_1",
        stationName: "Cocina Caliente",
      }).stationName,
    ).toBe("Cocina Caliente");
    expect(
      kdsRecallOrderSchema.parse({
        orderId: "ord_1",
        reason: "Falta guarnición",
      }).reason,
    ).toBe("Falta guarnición");
    expect(kdsMarkDeliveredSchema.safeParse({ orderId: "ord_1" }).success).toBe(
      true,
    );
    expect(
      kdsDismissMessageSchema.safeParse({ messageId: "msg_1" }).success,
    ).toBe(true);
    expect(kdsDismissMessageSchema.safeParse({ messageId: "" }).success).toBe(
      false,
    );
  });

  it("enforces item progress bounds and requires incrementBy or targetCompletedQty", () => {
    expect(
      kdsUpdateItemProgressSchema.safeParse({
        orderId: "ord_1",
        orderLineId: "line_1",
      }).success,
    ).toBe(false);

    expect(
      kdsUpdateItemProgressSchema.safeParse({
        orderId: "ord_1",
        orderLineId: "line_1",
        incrementBy: 1,
      }).success,
    ).toBe(true);

    expect(
      kdsUpdateItemProgressSchema.safeParse({
        orderId: "ord_1",
        orderLineId: "line_1",
        targetCompletedQty: 3,
      }).success,
    ).toBe(true);

    expect(
      kdsUpdateItemProgressSchema.safeParse({
        orderId: "ord_1",
        orderLineId: "line_1",
        incrementBy: 0,
      }).success,
    ).toBe(false);

    expect(
      kdsUpdateItemProgressSchema.safeParse({
        orderId: "ord_1",
        orderLineId: "line_1",
        targetCompletedQty: -1,
      }).success,
    ).toBe(false);
  });

  it("applies defaults and bounds on kdsHistoryQuerySchema", () => {
    expect(kdsHistoryQuerySchema.parse({})).toEqual({
      hoursBack: 24,
      limit: 100,
    });
    expect(kdsHistoryQuerySchema.safeParse({ hoursBack: 73 }).success).toBe(
      false,
    );
    expect(kdsHistoryQuerySchema.safeParse({ limit: 0 }).success).toBe(false);
  });
});

describe("KDS pure helpers and domain compatibility", () => {
  it("maps Prisma KdsStatus values to domain priority statuses", () => {
    expect(mapPrismaKdsStatusToDomain("PENDING")).toBe("NEW");
    expect(mapPrismaKdsStatusToDomain("IN_PREP")).toBe("PREPARING");
    expect(mapPrismaKdsStatusToDomain("READY")).toBe("READY");
    expect(mapPrismaKdsStatusToDomain("DELIVERED")).toBe("DELIVERED");
    expect(mapPrismaKdsStatusToDomain("IN_PREP", "CANCELLED")).toBe(
      "CANCELLED",
    );
  });

  it("formats elapsed seconds as MM:SS", () => {
    expect(formatKdsDurationMMSS(0)).toBe("00:00");
    expect(formatKdsDurationMMSS(65)).toBe("01:05");
    expect(formatKdsDurationMMSS(754)).toBe("12:34");
    expect(formatKdsDurationMMSS(-5)).toBe("00:00");
  });

  it("computes shift summary metrics with on-time vs late counts", () => {
    const empty = computeKdsShiftStats([]);
    expect(empty).toEqual({
      completedTickets: 0,
      deliveredTickets: 0,
      averagePrepMinutes: 0,
      onTimeCount: 0,
      lateCount: 0,
      onTimePercent: 100,
    });

    const stats = computeKdsShiftStats([
      {
        kdsStatus: "IN_PREP",
        createdAtIso: "2026-12-09T12:00:00.000Z",
        prepStartedAtIso: "2026-12-09T12:00:00.000Z",
        readyAtIso: null,
        targetMinutes: 10,
      },
      {
        kdsStatus: "READY",
        createdAtIso: "2026-12-09T12:00:00.000Z",
        prepStartedAtIso: "2026-12-09T12:01:00.000Z",
        readyAtIso: "2026-12-09T12:07:00.000Z", // 6 min <= 10 min -> on time
        targetMinutes: 10,
      },
      {
        kdsStatus: "DELIVERED",
        createdAtIso: "2026-12-09T12:00:00.000Z",
        prepStartedAtIso: "2026-12-09T12:00:00.000Z",
        readyAtIso: "2026-12-09T12:12:00.000Z", // 12 min > 8 min -> late
        targetMinutes: 8,
      },
    ]);

    expect(stats).toEqual({
      completedTickets: 2,
      deliveredTickets: 1,
      averagePrepMinutes: 9,
      onTimeCount: 1,
      lateCount: 1,
      onTimePercent: 50,
    });
  });

  it("enforces medical allergy gate and computes priority order via @dolphin/domain", () => {
    expect(hasMedicalAllergy("Alergia a nueces")).toBe(true);
    expect(hasMedicalAllergy("Sin cebolla")).toBe(false);

    const blocked = evaluateAllergyAckGate({
      notes: "Alergia a ajonjolí",
      allergyAckAt: null,
      items: [{ name: "Tostadas de Atún", quantity: 1 }],
    });
    expect(blocked.allowed).toBe(false);

    const allowed = evaluateAllergyAckGate({
      notes: "Alergia a ajonjolí",
      allergyAckAt: "2026-12-09T12:05:00.000Z",
      items: [{ name: "Tostadas de Atún", quantity: 1 }],
    });
    expect(allowed.allowed).toBe(true);

    const nowMs = Date.parse("2026-12-09T12:15:00.000Z");
    const priority = computeWhatToCookNow(
      [
        {
          id: "ord_fast",
          orderNumber: 1,
          status: "PREPARING",
          tableNumber: "Mesa 1",
          createdAt: "2026-12-09T12:12:00.000Z",
          items: [{ name: "Agua de Horchata", quantity: 1, prepTimeMinutes: 3 }],
        },
        {
          id: "ord_late",
          orderNumber: 2,
          status: "PREPARING",
          tableNumber: "Mesa 3",
          createdAt: "2026-12-09T12:00:00.000Z",
          items: [{ name: "Arrachera", quantity: 1, prepTimeMinutes: 10 }],
        },
      ],
      nowMs,
    );

    expect(priority.priorityOrderId).toBe("ord_late");
    expect(priority.isLate).toBe(true);
    expect(priority.alerts[0]?.level).toBe("red");
  });
});
