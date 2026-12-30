import { after } from "next/server";
import { sendNotification } from "web-push";
import { withTenantTransaction, type ReadyAlertDevice, type TenantContext } from "@dolphin/db";
import type { TenantSessionContext } from "@/lib/session";
import { getPushKeys, getPushSubject } from "./push-keys";
import {
  describeReadyOrder,
  pickAlertDevices,
  READY_ALERT_DEVICE_MS,
  type ReadyAlertMessage,
} from "./ready-alert";

/** A phone that was without signal gets it later, but not when the food is already cold. */
const ALERT_TTL_SECONDS = 10 * 60;
const SEND_TIMEOUT_MS = 8_000;
/** The phone removed Dolphin or took back the permission. */
const GONE_STATUS = new Set([404, 410]);

type AlertTarget = Pick<ReadyAlertDevice, "id" | "endpoint" | "p256dh" | "auth">;

/** Only phones opened today, of people who still work here. */
export function activeAlertDeviceWhere(locationId: string, now = Date.now()) {
  return {
    locationId,
    lastSeenAt: { gte: new Date(now - READY_ALERT_DEVICE_MS) },
    OR: [{ employeeId: null }, { employee: { is: { isActive: true } } }],
  };
}

/** Rings on every phone given and forgets the ones that no longer exist. Returns how many got it. */
export async function deliverAlert(
  tenantCtx: TenantContext,
  devices: readonly AlertTarget[],
  message: ReadyAlertMessage,
): Promise<number> {
  const keys = getPushKeys();
  if (!keys || devices.length === 0) return 0;
  const payload = JSON.stringify(message);
  const gone: string[] = [];
  let delivered = 0;
  await Promise.all(
    devices.map(async ({ id, endpoint, p256dh, auth }) => {
      try {
        await sendNotification({ endpoint, keys: { p256dh, auth } }, payload, {
          vapidDetails: { subject: getPushSubject(), ...keys },
          TTL: ALERT_TTL_SECONDS,
          // Without this, a sleeping Android phone may hold it for minutes.
          urgency: "high",
          topic: message.tag.slice(0, 32),
          timeout: SEND_TIMEOUT_MS,
        });
        delivered += 1;
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status !== undefined && GONE_STATUS.has(status)) gone.push(id);
        // The address of the phone is private, so it never reaches the log.
        else console.error("A ready alert was not delivered:", status ?? "no answer");
      }
    }),
  );
  if (gone.length > 0) {
    await withTenantTransaction(tenantCtx, (tx) =>
      tx.readyAlertDevice.deleteMany({ where: { id: { in: gone } } }),
    );
  }
  return delivered;
}

export async function sendReadyAlert(
  tenantCtx: TenantContext,
  locationId: string,
  orderId: string,
): Promise<number> {
  const found = await withTenantTransaction(tenantCtx, async (tx) => {
    const order = await tx.posOrder.findFirst({
      // Someone may have picked it up, or the kitchen may have taken it back, in the meantime.
      where: { id: orderId, locationId, kdsStatus: "READY" },
      select: {
        id: true,
        dailyFolio: true,
        serviceType: true,
        hasAllergy: true,
        operatorEmployeeId: true,
        createdByUserId: true,
        table: { select: { name: true } },
        location: { select: { readyAlertAudience: true } },
        lines: {
          where: { comboParentLineId: null, qty: { gt: 0 }, kdsItemStatus: "READY" },
          orderBy: { createdAt: "asc" },
          select: { productNameSnapshot: true, qty: true },
        },
      },
    });
    if (!order || order.location.readyAlertAudience === "OFF") return null;
    const devices = await tx.readyAlertDevice.findMany({
      where: activeAlertDeviceWhere(locationId),
    });
    return { order, devices };
  });
  if (!found) return 0;
  const { order, devices } = found;
  return deliverAlert(
    tenantCtx,
    pickAlertDevices(devices, order.location.readyAlertAudience, order),
    describeReadyOrder({
      ...order,
      tableName: order.table?.name ?? null,
      dishes: order.lines.map((line) => ({ name: line.productNameSnapshot, qty: Number(line.qty) })),
    }),
  );
}

/** After answering the kitchen: its screen never waits for the phones. */
export function announceReadyOrder(ctx: TenantSessionContext, orderId: string): void {
  after(async () => {
    try {
      await sendReadyAlert(ctx.tenantCtx, ctx.location.id, orderId);
    } catch (error) {
      console.error("Ready alerts failed:", error instanceof Error ? error.message : "");
    }
  });
}
