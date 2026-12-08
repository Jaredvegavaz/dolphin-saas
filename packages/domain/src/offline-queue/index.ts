import {
  applyOptimisticKdsMutation,
  type KdsOfflineActionType,
  type KdsOrderSnapshot,
} from "./kds-reducer";

export * from "./kds-reducer";

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface QueuedMutation<TAction extends string = string, TPayload = Record<string, unknown>> {
  id: string;
  idempotencyKey: string;
  entityId: string;
  action: TAction;
  payload: TPayload;
  expectedUpdatedAt?: string | null;
  createdAt: string;
}

export interface MutationConflict<TAction extends string = string> {
  mutationId: string;
  idempotencyKey: string;
  entityId: string;
  action: TAction;
  statusCode: number;
  message: string;
}

export interface DrainQueueResult<TAction extends string = string> {
  status: "drained" | "auth_required" | "offline";
  remainingCount: number;
  conflicts: MutationConflict<TAction>[];
  syncedCount: number;
  syncedIds: string[];
}

export interface MutationTransportResponse {
  status: number;
  errorMessage?: string;
}

export type MutationTransport<TAction extends string = string, TPayload = Record<string, unknown>> = (
  mutation: QueuedMutation<TAction, TPayload>
) => Promise<MutationTransportResponse>;

export type OptimisticReducer<
  TState,
  TAction extends string = string,
  TPayload = Record<string, unknown>,
> = (state: TState, mutation: QueuedMutation<TAction, TPayload>) => TState;

export interface OfflineQueueOptions {
  storage: StorageAdapter;
  storageKey?: string;
  generateId?: () => string;
  nowIso?: () => string;
}

export function createMemoryStorageAdapter(): StorageAdapter {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

function defaultGenerateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `mut-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export class OfflineMutationQueue<
  TAction extends string = string,
  TPayload = Record<string, unknown>,
> {
  private readonly storage: StorageAdapter;
  private readonly storageKey: string;
  private readonly generateId: () => string;
  private readonly nowIso: () => string;

  constructor(options: OfflineQueueOptions) {
    this.storage = options.storage;
    this.storageKey = options.storageKey ?? "dolphin_offline_mutation_queue_v1";
    this.generateId = options.generateId ?? defaultGenerateId;
    this.nowIso = options.nowIso ?? (() => new Date().toISOString());
  }

  load(): QueuedMutation<TAction, TPayload>[] {
    try {
      const raw = this.storage.getItem(this.storageKey);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as QueuedMutation<TAction, TPayload>[]) : [];
    } catch {
      return [];
    }
  }

  save(queue: readonly QueuedMutation<TAction, TPayload>[]): void {
    try {
      this.storage.setItem(this.storageKey, JSON.stringify(queue));
    } catch {
      // Ignore storage quota errors
    }
  }

  /**
   * Appends a mutation in FIFO order, deduplicating by `idempotencyKey`.
   */
  enqueue(input: {
    entityId: string;
    action: TAction;
    payload: TPayload;
    idempotencyKey?: string;
    expectedUpdatedAt?: string | null;
  }): QueuedMutation<TAction, TPayload>[] {
    const queue = this.load();
    const id = this.generateId();
    const key = input.idempotencyKey ?? id;

    if (queue.some((item) => item.idempotencyKey === key)) {
      return queue;
    }

    const nextItem: QueuedMutation<TAction, TPayload> = {
      id,
      idempotencyKey: key,
      entityId: input.entityId,
      action: input.action,
      payload: input.payload,
      ...(input.expectedUpdatedAt !== undefined
        ? { expectedUpdatedAt: input.expectedUpdatedAt }
        : {}),
      createdAt: this.nowIso(),
    };

    const updated = [...queue, nextItem];
    this.save(updated);
    return updated;
  }

  remove(mutationId: string): QueuedMutation<TAction, TPayload>[] {
    const queue = this.load();
    const updated = queue.filter((item) => item.id !== mutationId);
    this.save(updated);
    return updated;
  }

  clear(): void {
    this.storage.removeItem(this.storageKey);
  }

  /**
   * Applies queued mutations optimistically onto `initialState` via `reducer`.
   */
  applyOptimistic<TState>(
    initialState: TState,
    reducer: OptimisticReducer<TState, TAction, TPayload>
  ): TState {
    const queue = this.load();
    let current = initialState;
    for (const mutation of queue) {
      current = reducer(current, mutation);
    }
    return current;
  }

  /**
   * Drains FIFO mutations through `transport`:
   * - `2xx`: removes mutation and advances
   * - `400/404/409`: captures conflict, removes poisoned mutation, and continues
   * - `401/403`: pauses immediately without removing head (`auth_required`)
   * - other / network throw: pauses immediately without removing head (`offline`)
   */
  async drain(
    transport: MutationTransport<TAction, TPayload>
  ): Promise<DrainQueueResult<TAction>> {
    let queue = this.load();
    const conflicts: MutationConflict<TAction>[] = [];
    const syncedIds: string[] = [];
    let syncedCount = 0;

    while (queue.length > 0) {
      const head = queue[0]!;
      try {
        const res = await transport(head);

        if (res.status >= 200 && res.status < 300) {
          queue = this.remove(head.id);
          syncedIds.push(head.id);
          syncedCount += 1;
          continue;
        }

        if (res.status === 400 || res.status === 404 || res.status === 409) {
          conflicts.push({
            mutationId: head.id,
            idempotencyKey: head.idempotencyKey,
            entityId: head.entityId,
            action: head.action,
            statusCode: res.status,
            message: res.errorMessage?.trim() || `Conflicto al sincronizar (${res.status})`,
          });
          queue = this.remove(head.id);
          continue;
        }

        if (res.status === 401 || res.status === 403) {
          return {
            status: "auth_required",
            remainingCount: queue.length,
            conflicts,
            syncedCount,
            syncedIds,
          };
        }

        return {
          status: "offline",
          remainingCount: queue.length,
          conflicts,
          syncedCount,
          syncedIds,
        };
      } catch {
        return {
          status: "offline",
          remainingCount: queue.length,
          conflicts,
          syncedCount,
          syncedIds,
        };
      }
    }

    return {
      status: "drained",
      remainingCount: 0,
      conflicts,
      syncedCount,
      syncedIds,
    };
  }
}

export function applyPendingKdsMutations<T extends KdsOrderSnapshot>(
  serverOrders: readonly T[],
  queue: ReadonlyArray<QueuedMutation<KdsOfflineActionType, Record<string, unknown>>>
): T[] {
  if (queue.length === 0) {
    return [...serverOrders];
  }

  let current = serverOrders.map((o) => ({
    ...o,
    items: o.items.map((item) => ({ ...item })),
  }));

  for (const mutation of queue) {
    current = current.map((order) => {
      if (order.id !== mutation.entityId) return order;
      return applyOptimisticKdsMutation(
        order,
        mutation.action,
        mutation.payload,
        mutation.createdAt
      );
    });
  }

  return current;
}
