"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { getWakeLockSupport, useWakeLockSupported } from "./wake-lock";
import {
  OfflineMutationQueue,
  type KdsOfflineActionType,
  type QueuedMutation,
} from "@dolphin/domain";
import { toast } from "@dolphin/ui";
import {
  kdsAckAllergyAction,
  kdsBumpReadyAction,
  kdsStartPrepAction,
  kdsUpdateItemProgressAction,
} from "@/actions/kds";
import {
  kdsMarkDeliveredAction,
  kdsRecallOrderAction,
} from "@/actions/kds-dispatch";
import { pollKdsBoardAction } from "@/actions/kds-feed";
import { createBrowserLocalStorageAdapter } from "./kds-domain-adapter";
import { playKdsNotificationChime, speakEsMxTicketAnnouncement } from "./kds-announcements";
import { resolveStationId, viewTicketFromStation } from "./kds-station-view";
import type { KdsBoardBootstrap, KdsTicketDto } from "./types";

function subscribeOnlineStatus(callback: () => void): () => void {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnlineSnapshot(): boolean {
  return typeof navigator === "undefined" ? true : navigator.onLine;
}

function getServerOnlineSnapshot(): boolean {
  return true;
}

function stationScope(payload: Record<string, unknown>): {
  stationId?: string;
  lineIds?: string[];
} {
  return {
    stationId: typeof payload.stationId === "string" ? payload.stationId : undefined,
    lineIds: Array.isArray(payload.lineIds) ? payload.lineIds.map(String) : undefined,
  };
}

export function useKdsLiveSync(initialData: KdsBoardBootstrap, stationId: string) {
  const [board, setBoard] = useState<KdsBoardBootstrap>(initialData);
  const [nowMs, setNowMs] = useState<number>(
    () => Date.parse(initialData.serverNowIso) || Date.now(),
  );
  const [pendingActionKey, setPendingActionKey] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  // The server cannot know what the browser supports; deciding it in the first render broke hydration.
  const wakeLockSupported = useWakeLockSupported();
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const wakeLockStatus: "active" | "inactive" | "unsupported" = !wakeLockSupported
    ? "unsupported"
    : wakeLockActive
      ? "active"
      : "inactive";
  const wakeLockSentinelRef = useRef<WakeLockSentinel | null>(null);

  const isOnline = useSyncExternalStore(
    subscribeOnlineStatus,
    getOnlineSnapshot,
    getServerOnlineSnapshot,
  );

  const offlineQueue = useMemo(
    () =>
      new OfflineMutationQueue<KdsOfflineActionType, Record<string, unknown>>({
        storage: createBrowserLocalStorageAdapter(),
        storageKey: `dolphin_kds_queue_${initialData.locationId}`,
      }),
    [initialData.locationId],
  );

  const [queuedMutations, setQueuedMutations] = useState<
    QueuedMutation<KdsOfflineActionType, Record<string, unknown>>[]
  >([]);

  const seenLineIdsRef = useRef<Set<string>>(
    new Set(initialData.tickets.flatMap((ticket) => ticket.lines.map((line) => line.id))),
  );
  const ttsEnabledRef = useRef(ttsEnabled);
  const soundEnabledRef = useRef(soundEnabled);
  const stationIdRef = useRef(stationId);
  useEffect(() => {
    ttsEnabledRef.current = ttsEnabled;
    soundEnabledRef.current = soundEnabled;
    stationIdRef.current = stationId;
  }, [ttsEnabled, soundEnabled, stationId]);

  const refreshBoard = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    try {
      const res = await pollKdsBoardAction();
      if (!res.ok) return;
      const selected = resolveStationId(stationIdRef.current, res.data.stations);
      for (const ticket of res.data.tickets) {
        // Only what this kitchen has to cook makes noise, later rounds included.
        const arrived = viewTicketFromStation(ticket, selected, res.data.stations).lines.filter(
          (line) => !seenLineIdsRef.current.has(line.id),
        );
        for (const line of ticket.lines) seenLineIdsRef.current.add(line.id);
        if (arrived.length === 0) continue;
        if (soundEnabledRef.current) playKdsNotificationChime();
        if (ttsEnabledRef.current) speakEsMxTicketAnnouncement(ticket);
      }
      setBoard(res.data);
    } catch {
      // Ignore transient network errors during poll.
    }
  }, []);

  const drainOfflineQueue = useCallback(async () => {
    const current = offlineQueue.load();
    setQueuedMutations(current);
    if (current.length === 0) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) return;

    setIsSyncing(true);
    try {
      const result = await offlineQueue.drain(async (mutation) => {
        try {
          let res: { ok: boolean; error?: string };
          const scope = stationScope(mutation.payload);
          switch (mutation.action) {
            case "kds_start_prep":
              res = await kdsStartPrepAction({ orderId: mutation.entityId, ...scope });
              break;
            case "kds_update_item_units":
              res = await kdsUpdateItemProgressAction({
                orderId: mutation.entityId,
                stationId: scope.stationId,
                orderLineId: String(mutation.payload.itemId ?? ""),
                targetCompletedQty: Number(
                  mutation.payload.completedQuantity ?? 0,
                ),
              });
              break;
            case "kds_ack_allergy":
              res = await kdsAckAllergyAction({ orderId: mutation.entityId });
              break;
            case "kds_bump_ready":
              res = await kdsBumpReadyAction({ orderId: mutation.entityId, ...scope });
              break;
            case "kds_recall":
              res = await kdsRecallOrderAction({
                orderId: mutation.entityId,
                ...scope,
                reason:
                  typeof mutation.payload.reason === "string"
                    ? mutation.payload.reason
                    : undefined,
              });
              break;
            case "kds_mark_picked_up":
              res = await kdsMarkDeliveredAction({ orderId: mutation.entityId, ...scope });
              break;
            default:
              return { status: 400, errorMessage: "Acción no disponible" };
          }
          if (res.ok) return { status: 200 };
          return { status: 409, errorMessage: res.error ?? "Otro equipo ya cambió este pedido" };
        } catch {
          return { status: 503 };
        }
      });

      setQueuedMutations(offlineQueue.load());
      for (const conflict of result.conflicts) {
        toast.warning(conflict.message);
      }
      if (result.syncedCount > 0) {
        toast.success(`${result.syncedCount} operaciones sincronizadas`);
        await refreshBoard();
      }
    } finally {
      setIsSyncing(false);
    }
  }, [offlineQueue, refreshBoard]);

  useEffect(() => {
    const timerId = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timerId);
  }, []);

  useEffect(() => {
    const syncTimer = window.setTimeout(() => {
      void drainOfflineQueue();
    }, 0);
    const handleOnline = () => {
      void drainOfflineQueue();
    };
    window.addEventListener("online", handleOnline);
    return () => {
      window.clearTimeout(syncTimer);
      window.removeEventListener("online", handleOnline);
    };
  }, [drainOfflineQueue]);

  useEffect(() => {
    let eventSource: EventSource | null = null;
    if (typeof EventSource !== "undefined") {
      try {
        eventSource = new EventSource("/api/realtime/events?channel=kds");
        const onEvent = () => {
          void refreshBoard();
        };
        const eventTypes = [
          "message",
          "kds.started_prep",
          "kds.item_progress",
          "kds.allergy_ack",
          "kds.order_ready",
          "kds.recalled",
          "kds.delivered",
          "waiter.ping",
          "kitchen_message.created",
          "kitchen_message.dismissed",
          "order.sent_to_kitchen",
        ];
        for (const evType of eventTypes) {
          eventSource.addEventListener(evType, onEvent);
        }
      } catch {
        eventSource = null;
      }
    }

    const pollId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshBoard();
      }
    }, 4000);

    return () => {
      eventSource?.close();
      window.clearInterval(pollId);
    };
  }, [refreshBoard]);

  const toggleWakeLock = useCallback(async () => {
    if (!getWakeLockSupport()) return;
    if (wakeLockSentinelRef.current) {
      try {
        await wakeLockSentinelRef.current.release();
      } catch {
        // Ignore release errors.
      }
      wakeLockSentinelRef.current = null;
      setWakeLockActive(false);
      return;
    }
    try {
      const sentinel = await navigator.wakeLock.request("screen");
      wakeLockSentinelRef.current = sentinel;
      setWakeLockActive(true);
      sentinel.addEventListener("release", () => {
        wakeLockSentinelRef.current = null;
        setWakeLockActive(false);
      });
    } catch {
      setWakeLockActive(false);
      toast.warning("El navegador no permitió mantener la pantalla activa");
    }
  }, []);

  useEffect(() => {
    return () => {
      if (wakeLockSentinelRef.current) {
        void wakeLockSentinelRef.current.release().catch(() => undefined);
      }
    };
  }, []);

  const queueOrRun = useCallback(
    async (
      orderId: string,
      offlineAction: KdsOfflineActionType,
      offlinePayload: Record<string, unknown>,
      runServer: () => Promise<{
        ok: boolean;
        data?: { ticket: KdsTicketDto };
        error?: string;
      }>,
      successMsg?: string,
    ) => {
      if (!isOnline) {
        const nextQueue = offlineQueue.enqueue({
          entityId: orderId,
          action: offlineAction,
          payload: offlinePayload,
        });
        setQueuedMutations(nextQueue);
        toast.info("Sin conexión — guardado en cola local");
        return;
      }

      setPendingActionKey(orderId);
      try {
        const res = await runServer();
        if (!res.ok || !res.data) {
          toast.error(res.error ?? "No pudimos completar la acción");
          return;
        }
        const updatedTicket = res.data.ticket;
        setBoard((prev) => ({
          ...prev,
          tickets: prev.tickets.map((t) =>
            t.id === updatedTicket.id ? updatedTicket : t,
          ),
        }));
        if (successMsg) toast.success(successMsg);
      } catch {
        const nextQueue = offlineQueue.enqueue({
          entityId: orderId,
          action: offlineAction,
          payload: offlinePayload,
        });
        setQueuedMutations(nextQueue);
        toast.warning("Conexión inestable — operación en cola local");
      } finally {
        setPendingActionKey(null);
      }
    },
    [isOnline, offlineQueue],
  );

  return {
    board,
    setBoard,
    nowMs,
    pendingActionKey,
    setPendingActionKey,
    isOnline,
    isSyncing,
    queuedMutations,
    ttsEnabled,
    setTtsEnabled,
    soundEnabled,
    setSoundEnabled,
    wakeLockStatus,
    toggleWakeLock,
    drainOfflineQueue,
    queueOrRun,
  };
}
