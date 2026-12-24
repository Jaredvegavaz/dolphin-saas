import type { KdsItemStatus, Prisma, TenantTxClient } from "@dolphin/db";
import { isKitchenLineDone, selectKitchenLines } from "@/lib/kitchen-lines";

const activeLineWhere = {
  qty: { gt: 0 },
  kdsItemStatus: { not: "CANCELLED" },
} satisfies Prisma.PosOrderLineWhereInput;

const lineProgressSelect = {
  id: true,
  comboParentLineId: true,
  qty: true,
  completedQty: true,
  kdsItemStatus: true,
} satisfies Prisma.PosOrderLineSelect;

export interface KitchenLineProgress {
  id: string;
  comboParentLineId: string | null;
  qty: number;
  completedQty: number;
  kdsItemStatus: KdsItemStatus;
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

/**
 * Finishes the given dishes, or every one when the caller names none. The caller names them so
 * that a dish sent after the cook last saw the order is not marked by accident.
 * Returns whether the whole order is done.
 */
export async function finishKitchenLines(
  tx: TenantTxClient,
  orderId: string,
  status: "READY" | "DELIVERED",
  lineIds?: readonly string[],
): Promise<boolean> {
  const named = lineIds ? new Set(lineIds) : null;
  const before = await loadActiveLines(tx, orderId);
  for (const line of selectKitchenLines(before)) {
    const isTarget = !named || named.has(line.id);
    if (line.kdsItemStatus === "DELIVERED" || (!isTarget && !isKitchenLineDone(line))) continue;
    await tx.posOrderLine.update({
      where: { id: line.id },
      data: { completedQty: line.qty, kdsItemStatus: status },
    });
  }
  const after = await loadActiveLines(tx, orderId);
  await syncCombos(tx, after);
  return selectKitchenLines(after).every(isKitchenLineDone);
}

/** Sends the given dishes, or every one when the caller names none, back to preparation. */
export async function reopenKitchenLines(
  tx: TenantTxClient,
  orderId: string,
  lineIds?: readonly string[],
): Promise<void> {
  await tx.posOrderLine.updateMany({
    where: { orderId, ...activeLineWhere, ...(lineIds ? { id: { in: [...lineIds] } } : {}) },
    data: { completedQty: 0, kdsItemStatus: "IN_PREP" },
  });
  await syncCombos(tx, await loadActiveLines(tx, orderId));
}

export async function setKitchenLineProgress(
  tx: TenantTxClient,
  orderId: string,
  lineId: string,
  completedQty: number,
  done: boolean,
): Promise<void> {
  await tx.posOrderLine.update({
    where: { id: lineId },
    data: { completedQty, kdsItemStatus: done ? "READY" : "IN_PREP" },
  });
  await syncCombos(tx, await loadActiveLines(tx, orderId));
}
