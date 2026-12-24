import type { TenantTxClient } from "@dolphin/db";

/*
 * Row locks that serialize work on an order until the transaction ends.
 *
 * Take the lock BEFORE reading the rows it protects: under READ COMMITTED the
 * next query then sees whatever the previous holder committed. When both are
 * needed, lock the order first and the branch second, so that transactions
 * cannot deadlock. `NO KEY UPDATE` keeps foreign-key inserts from waiting.
 */

/** Serializes payments, refunds and edits of one order. */
export async function lockOrder(
  tx: TenantTxClient,
  orderId: string,
): Promise<void> {
  await tx.$executeRaw`SELECT id FROM "PosOrder" WHERE id = ${orderId} FOR NO KEY UPDATE`;
}

/** Same as `lockOrder`, for callers that only know the table. */
export async function lockOpenTableOrders(
  tx: TenantTxClient,
  tableId: string,
): Promise<void> {
  await tx.$executeRaw`SELECT id FROM "PosOrder" WHERE "tableId" = ${tableId} AND state = 'DRAFT' FOR NO KEY UPDATE`;
}

/** Serializes daily folio allocation in one branch. */
export async function lockBranchFolios(
  tx: TenantTxClient,
  locationId: string,
): Promise<void> {
  await tx.$executeRaw`SELECT id FROM "Location" WHERE id = ${locationId} FOR NO KEY UPDATE`;
}
