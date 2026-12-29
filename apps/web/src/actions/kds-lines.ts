import type { KdsItemStatus, Prisma, TenantTxClient } from "@dolphin/db";
import {
  dishEventAuthor,
  recordDishEvents,
  resolveCookId,
  type DishEventAuthor,
} from "@/lib/dish-events";
import { isHeldLine, isKitchenLineDone, selectKitchenLines } from "@/lib/kitchen-lines";
import type { TenantSessionContext } from "@/lib/session";

const activeLineWhere = {
  qty: { gt: 0 },
  kdsItemStatus: { not: "CANCELLED" },
} satisfies Prisma.PosOrderLineWhereInput;

const lineProgressSelect = {
  id: true,
  comboParentLineId: true,
  qty: true,
  completedQty: true,
  deliveredQty: true,
  kdsItemStatus: true,
  orderCourse: { select: { fired: true } },
} satisfies Prisma.PosOrderLineSelect;

export interface KitchenLineProgress {
  id: string;
  comboParentLineId: string | null;
  qty: number;
  completedQty: number;
  deliveredQty: number;
  kdsItemStatus: KdsItemStatus;
  courseFired: boolean | null;
}

/** Who is touching the kitchen screen, so every change leaves its record. */
export interface KitchenLineActor {
  author: DishEventAuthor;
  stationId?: string;
  /** Who cooked or carried the dishes, when the screen knows. */
  doneByEmployeeId?: string | null;
}

export async function kitchenActor(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
  input: { stationId?: string; cookId?: string },
): Promise<KitchenLineActor> {
  return {
    author: dishEventAuthor(ctx),
    stationId: input.stationId,
    doneByEmployeeId: await resolveCookId(tx, ctx.location.id, input.cookId),
  };
}

async function loadActiveLines(
  tx: TenantTxClient,
  orderId: string,
): Promise<KitchenLineProgress[]> {
  const rows = await tx.posOrderLine.findMany({
    where: { orderId, ...activeLineWhere },
    select: lineProgressSelect,
  });
  return rows.map((row) => ({
    ...row,
    qty: Number(row.qty),
    completedQty: Number(row.completedQty),
    deliveredQty: Number(row.deliveredQty),
    courseFired: row.orderCourse?.fired ?? null,
  }));
}

/** Combos have no kitchen of their own: they follow their dishes. */
async function syncCombos(tx: TenantTxClient, lines: readonly KitchenLineProgress[]): Promise<void> {
  for (const combo of lines) {
    const dishes = lines.filter((line) => line.comboParentLineId === combo.id);
    if (dishes.length === 0) continue;
    const done = dishes.every(isKitchenLineDone);
    const delivered = dishes.every((dish) => dish.kdsItemStatus === "DELIVERED");
    await tx.posOrderLine.update({
      where: { id: combo.id },
      data: {
        completedQty: done ? combo.qty : 0,
        kdsItemStatus: delivered ? "DELIVERED" : done ? "READY" : "IN_PREP",
      },
    });
  }
}

/** Moves the given dishes, or every one when the caller names none, from the queue to the stove. */
export async function startKitchenLines(
  tx: TenantTxClient,
  actor: KitchenLineActor,
  orderId: string,
  lineIds?: readonly string[],
): Promise<void> {
  const pending = await tx.posOrderLine.findMany({
    where: {
      orderId,
      kdsItemStatus: "PENDING",
      qty: { gt: 0 },
      ...(lineIds ? { id: { in: [...lineIds] } } : {}),
    },
    select: { id: true, qty: true, comboParentLineId: true },
  });
  await tx.posOrderLine.updateMany({
    where: { id: { in: pending.map((line) => line.id) } },
    data: { kdsItemStatus: "IN_PREP" },
  });
  const started = selectKitchenLines(pending).map((line) => ({
    orderLineId: line.id,
    qty: Number(line.qty),
  }));
  await recordDishEvents(tx, actor.author, "STARTED", started, actor);
}

/**
 * Finishes the given dishes, or every one already asked for when the caller names none. The caller
 * names them so that a dish sent after the cook last saw the order is not marked by accident.
 * Returns whether the order is done: a course nobody has asked for yet does not count.
 */
export async function finishKitchenLines(
  tx: TenantTxClient,
  actor: KitchenLineActor,
  orderId: string,
  status: "READY" | "DELIVERED",
  lineIds?: readonly string[],
): Promise<boolean> {
  const named = lineIds ? new Set(lineIds) : null;
  const before = await loadActiveLines(tx, orderId);
  const changed: { orderLineId: string; qty: number }[] = [];
  for (const line of selectKitchenLines(before)) {
    const isTarget = named ? named.has(line.id) : !isHeldLine(line, before);
    if (line.kdsItemStatus === "DELIVERED" || (!isTarget && !isKitchenLineDone(line))) continue;
    await tx.posOrderLine.update({
      where: { id: line.id },
      data: {
        completedQty: line.qty,
        kdsItemStatus: status,
        ...(status === "DELIVERED" ? { deliveredQty: line.qty } : {}),
      },
    });
    changed.push({
      orderLineId: line.id,
      qty: line.qty - (status === "DELIVERED" ? line.deliveredQty : line.completedQty),
    });
  }
  await recordDishEvents(tx, actor.author, status, changed, actor);
  const after = await loadActiveLines(tx, orderId);
  await syncCombos(tx, after);
  return selectKitchenLines(after)
    .filter((line) => !isHeldLine(line, after))
    .every(isKitchenLineDone);
}

/** Sends the given dishes, or every one when the caller names none, back to preparation. */
export async function reopenKitchenLines(
  tx: TenantTxClient,
  actor: KitchenLineActor,
  orderId: string,
  lineIds?: readonly string[],
): Promise<void> {
  const named = lineIds ? new Set(lineIds) : null;
  const before = selectKitchenLines(await loadActiveLines(tx, orderId));
  await tx.posOrderLine.updateMany({
    where: { orderId, ...activeLineWhere, ...(lineIds ? { id: { in: [...lineIds] } } : {}) },
    data: { completedQty: 0, deliveredQty: 0, kdsItemStatus: "IN_PREP" },
  });
  const reopened = before
    .filter((line) => !named || named.has(line.id))
    .map((line) => ({ orderLineId: line.id, qty: line.completedQty }));
  await recordDishEvents(tx, actor.author, "REOPENED", reopened, actor);
  await syncCombos(tx, await loadActiveLines(tx, orderId));
}

export async function setKitchenLineProgress(
  tx: TenantTxClient,
  actor: KitchenLineActor,
  orderId: string,
  line: { id: string; completedQty: number },
  completedQty: number,
  done: boolean,
): Promise<void> {
  const reopened = line.completedQty - completedQty;
  await tx.posOrderLine.update({
    where: { id: line.id },
    data: {
      completedQty,
      kdsItemStatus: done ? "READY" : "IN_PREP",
      ...(reopened > 0 ? { deliveredQty: 0 } : {}),
    },
  });
  await recordDishEvents(
    tx,
    actor.author,
    reopened > 0 ? "REOPENED" : "READY",
    [{ orderLineId: line.id, qty: Math.abs(reopened) }],
    actor,
  );
  await syncCombos(tx, await loadActiveLines(tx, orderId));
}

/** Delivers what the kitchen finished; a dish still being cooked or not sent yet stays pending. */
export async function deliverReadyLines(
  tx: TenantTxClient,
  actor: KitchenLineActor,
  orderId: string,
): Promise<void> {
  const ready = selectKitchenLines(await loadActiveLines(tx, orderId)).filter(isKitchenLineDone);
  await finishKitchenLines(tx, actor, orderId, "DELIVERED", ready.map((line) => line.id));
}
