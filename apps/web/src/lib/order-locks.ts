import type { TenantTxClient } from "@dolphin/db";

/*
 * Row locks that serialize work on an order until the transaction ends.
 *
 * Take the lock BEFORE reading the rows it protects: under READ COMMITTED the
 * next query then sees whatever the previous holder committed. When several are
 * needed, always lock in this order so that transactions cannot deadlock:
 * table, shift, order, branch, kitchen. `NO KEY UPDATE` keeps foreign-key inserts from
 * waiting.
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

/**
 * Serializes opening, moving and joining on one table, so it never holds two
 * bills. Returns the main table: the parent when it is joined to another one.
 */
export async function lockTable(
  tx: TenantTxClient,
  tableId: string,
): Promise<string> {
  await tx.$executeRaw`SELECT id FROM "RestaurantTable" WHERE id = ${tableId} FOR NO KEY UPDATE`;
  const table = await tx.restaurantTable.findUnique({
    where: { id: tableId },
    select: { parentTableId: true },
  });
  if (!table?.parentTableId) return tableId;
  await tx.$executeRaw`SELECT id FROM "RestaurantTable" WHERE id = ${table.parentTableId} FOR NO KEY UPDATE`;
  return table.parentTableId;
}

/**
 * Serializes money movements with the closing of the branch's open shifts. After
 * waiting for a closing, that shift is no longer open and must be read again.
 */
export async function lockOpenShifts(
  tx: TenantTxClient,
  locationId: string,
): Promise<void> {
  await tx.$executeRaw`SELECT id FROM "PosSession" WHERE "locationId" = ${locationId} AND state <> 'CLOSED' ORDER BY id FOR NO KEY UPDATE`;
}

/** Serializes daily folio allocation in one branch. */
export async function lockBranchFolios(
  tx: TenantTxClient,
  locationId: string,
): Promise<void> {
  await tx.$executeRaw`SELECT id FROM "Location" WHERE id = ${locationId} FOR NO KEY UPDATE`;
}

/** Serializes who gets the dishes of one kitchen, so two orders do not pick the same free cook. */
export async function lockKitchenStation(
  tx: TenantTxClient,
  stationId: string,
): Promise<void> {
  await tx.$executeRaw`SELECT id FROM "KitchenStation" WHERE id = ${stationId} FOR NO KEY UPDATE`;
}
