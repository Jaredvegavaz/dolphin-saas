import type { StorageAdapter } from "@dolphin/domain";
import { getOfflineDb, type DolphinOfflineDb, type KvStoreRecord } from "./db";

export interface KvStoreTableLike {
  where(index: "namespace"): {
    equals(value: string): {
      toArray(): Promise<KvStoreRecord[]>;
      delete(): Promise<number>;
    };
  };
  put(record: KvStoreRecord): Promise<unknown>;
  delete(key: string): Promise<void>;
}

export interface OfflineKvDatabaseLike {
  kvStore: KvStoreTableLike;
}

export interface DexieStorageAdapterOptions {
  db?: OfflineKvDatabaseLike;
  autoHydrate?: boolean;
  useLocalStorageMirror?: boolean;
}

export interface DexieStorageAdapter extends StorageAdapter {
  readonly namespace: string;
  hydrate(): Promise<void>;
  flush(): Promise<void>;
  clearNamespace(): Promise<void>;
}

export interface RegisterServiceWorkerOptions {
  scriptUrl?: string;
  scope?: string;
  onUpdateReady?: (registration: ServiceWorkerRegistration) => void;
}

const MIRROR_PREFIX = "dolphin:idb-mirror:";

function buildCompoundKey(namespace: string, rawKey: string): string {
  return `${namespace}:${rawKey}`;
}

function stripCompoundPrefix(namespace: string, compoundKey: string): string {
  const prefix = `${namespace}:`;
  return compoundKey.startsWith(prefix)
    ? compoundKey.slice(prefix.length)
    : compoundKey;
}

function getSafeLocalStorage(enabled: boolean): Storage | null {
  if (!enabled || typeof window === "undefined") {
    return null;
  }
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function canUseIndexedDb(customDb?: OfflineKvDatabaseLike): boolean {
  if (customDb) return true;
  return typeof indexedDB !== "undefined";
}

/**
 * Creates a synchronous `StorageAdapter` (compatible with `@dolphin/domain`'s
 * `OfflineMutationQueue`) backed by Dexie `kvStore` in IndexedDB with an
 * in-memory cache and optional `localStorage` mirror for instant cold reads.
 */
export function createDexieStorageAdapter(
  namespace: string,
  options: DexieStorageAdapterOptions = {},
): DexieStorageAdapter {
  const normalizedNs = namespace.trim() || "default";
  const cache = new Map<string, string>();
  const dirtyKeys = new Set<string>();
  const mirror = getSafeLocalStorage(options.useLocalStorageMirror ?? true);
  let dbInstance: OfflineKvDatabaseLike | null = options.db ?? null;
  let writeChain: Promise<void> = Promise.resolve();

  const resolveDb = (): OfflineKvDatabaseLike | null => {
    if (dbInstance) return dbInstance;
    if (!canUseIndexedDb(options.db)) return null;
    const db: DolphinOfflineDb = getOfflineDb();
    dbInstance = db;
    return db;
  };

  const mirrorKey = (rawKey: string): string =>
    `${MIRROR_PREFIX}${normalizedNs}:${rawKey}`;

  const enqueueWrite = (task: () => Promise<void>): void => {
    writeChain = writeChain.then(task).catch(() => undefined);
  };

  const hydrate = async (): Promise<void> => {
    const db = resolveDb();
    if (!db) return;

    try {
      const records = await db.kvStore
        .where("namespace")
        .equals(normalizedNs)
        .toArray();

      for (const record of records) {
        const rawKey = stripCompoundPrefix(normalizedNs, record.key);
        if (dirtyKeys.has(rawKey)) {
          continue;
        }
        cache.set(rawKey, record.value);
        if (mirror) {
          try {
            mirror.setItem(mirrorKey(rawKey), record.value);
          } catch {
            // Ignore mirror quota errors
          }
        }
      }
    } catch {
      // Ignore IndexedDB unavailability / private browsing failures
    }
  };

  if (options.autoHydrate !== false && canUseIndexedDb(options.db)) {
    void hydrate();
  }

  return {
    namespace: normalizedNs,

    getItem(key: string): string | null {
      const cached = cache.get(key);
      if (cached !== undefined) {
        return cached;
      }
      if (dirtyKeys.has(key)) {
        return null;
      }
      if (mirror) {
        try {
          const mirrored = mirror.getItem(mirrorKey(key));
          if (mirrored !== null) {
            cache.set(key, mirrored);
            return mirrored;
          }
        } catch {
          // Ignore storage read errors
        }
      }
      return null;
    },

    setItem(key: string, value: string): void {
      dirtyKeys.add(key);
      cache.set(key, value);

      if (mirror) {
        try {
          mirror.setItem(mirrorKey(key), value);
        } catch {
          // Ignore mirror quota errors
        }
      }

      const db = resolveDb();
      if (db) {
        const compoundKey = buildCompoundKey(normalizedNs, key);
        const updatedAt = new Date().toISOString();
        enqueueWrite(async () => {
          await db.kvStore.put({
            key: compoundKey,
            namespace: normalizedNs,
            value,
            updatedAt,
          });
        });
      }
    },

    removeItem(key: string): void {
      dirtyKeys.add(key);
      cache.delete(key);

      if (mirror) {
        try {
          mirror.removeItem(mirrorKey(key));
        } catch {
          // Ignore mirror errors
        }
      }

      const db = resolveDb();
      if (db) {
        const compoundKey = buildCompoundKey(normalizedNs, key);
        enqueueWrite(async () => {
          await db.kvStore.delete(compoundKey);
        });
      }
    },

    hydrate,

    async flush(): Promise<void> {
      await writeChain;
    },

    async clearNamespace(): Promise<void> {
      for (const key of cache.keys()) {
        dirtyKeys.add(key);
        if (mirror) {
          try {
            mirror.removeItem(mirrorKey(key));
          } catch {
            // Ignore mirror errors
          }
        }
      }
      cache.clear();

      const db = resolveDb();
      if (db) {
        enqueueWrite(async () => {
          await db.kvStore.where("namespace").equals(normalizedNs).delete();
        });
      }
      await writeChain;
    },
  };
}

export async function registerServiceWorker(
  options: RegisterServiceWorkerOptions = {},
): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return null;
  }

  try {
    const registration = await navigator.serviceWorker.register(
      options.scriptUrl ?? "/sw.js",
      { scope: options.scope ?? "/" },
    );

    if (options.onUpdateReady) {
      registration.addEventListener("updatefound", () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener("statechange", () => {
          if (
            installing.state === "installed" &&
            navigator.serviceWorker.controller
          ) {
            options.onUpdateReady?.(registration);
          }
        });
      });
    }

    return registration;
  } catch {
    return null;
  }
}
