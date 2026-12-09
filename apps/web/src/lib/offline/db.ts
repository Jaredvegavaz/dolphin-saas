import Dexie, { type DexieOptions, type EntityTable } from "dexie";

export interface KvStoreRecord {
  key: string;
  namespace: string;
  value: string;
  updatedAt: string;
}

export interface DraftOrderRecord {
  id: string;
  organizationId: string;
  locationId: string;
  tableId: string | null;
  payloadJson: string;
  updatedAt: string;
}

export interface PaidOrderBackupRecord {
  id: string;
  organizationId: string;
  locationId: string;
  clientUuid: string;
  payloadJson: string;
  synced: 0 | 1;
  createdAt: string;
}

export const OFFLINE_DB_NAME = "dolphin_offline_v1";

export class DolphinOfflineDb extends Dexie {
  kvStore!: EntityTable<KvStoreRecord, "key">;
  draftOrders!: EntityTable<DraftOrderRecord, "id">;
  paidOrderBackups!: EntityTable<PaidOrderBackupRecord, "id">;

  constructor(name = OFFLINE_DB_NAME, options?: DexieOptions) {
    super(name, options);

    this.version(1).stores({
      kvStore: "key, namespace, updatedAt",
      draftOrders: "id, organizationId, locationId, tableId, updatedAt",
      paidOrderBackups: "id, organizationId, locationId, synced, createdAt",
    });
  }
}

let sharedDb: DolphinOfflineDb | null = null;

export function getOfflineDb(options?: DexieOptions): DolphinOfflineDb {
  if (options) {
    return new DolphinOfflineDb(OFFLINE_DB_NAME, options);
  }
  if (!sharedDb) {
    sharedDb = new DolphinOfflineDb(OFFLINE_DB_NAME);
  }
  return sharedDb;
}

export async function saveDraftOrder(
  record: DraftOrderRecord,
  db: DolphinOfflineDb = getOfflineDb(),
): Promise<string> {
  return db.draftOrders.put(record);
}

export async function listDraftOrders(
  organizationId: string,
  locationId: string,
  db: DolphinOfflineDb = getOfflineDb(),
): Promise<DraftOrderRecord[]> {
  return db.draftOrders
    .where("locationId")
    .equals(locationId)
    .filter((row) => row.organizationId === organizationId)
    .toArray();
}

export async function deleteDraftOrder(
  id: string,
  db: DolphinOfflineDb = getOfflineDb(),
): Promise<void> {
  await db.draftOrders.delete(id);
}

export async function savePaidOrderBackup(
  record: PaidOrderBackupRecord,
  db: DolphinOfflineDb = getOfflineDb(),
): Promise<string> {
  return db.paidOrderBackups.put(record);
}

export async function listPendingPaidOrderBackups(
  organizationId: string,
  locationId: string,
  db: DolphinOfflineDb = getOfflineDb(),
): Promise<PaidOrderBackupRecord[]> {
  return db.paidOrderBackups
    .where("locationId")
    .equals(locationId)
    .filter((row) => row.organizationId === organizationId && row.synced === 0)
    .toArray();
}

export async function markPaidOrderBackupSynced(
  id: string,
  db: DolphinOfflineDb = getOfflineDb(),
): Promise<number> {
  return db.paidOrderBackups.update(id, { synced: 1 });
}
