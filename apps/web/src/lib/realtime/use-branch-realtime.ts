"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { BranchRealtimeEvent } from "./types";

export type RealtimeConnectionStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "offline";

export interface UseBranchRealtimeOptions {
  channel?: string;
  locationId?: string;
  onEvent: (event: BranchRealtimeEvent) => void;
  enabled?: boolean;
  initialSince?: string;
  baseReconnectMs?: number;
  maxReconnectMs?: number;
}

export interface UseBranchRealtimeResult {
  status: RealtimeConnectionStatus;
  lastEventAt: string | null;
  reconnectAttempt: number;
  syncNow: () => Promise<void>;
}

interface JsonEventsResponse {
  serverTime?: string;
  events?: BranchRealtimeEvent[];
}

const DEFAULT_BASE_RECONNECT_MS = 1_000;
const DEFAULT_MAX_RECONNECT_MS = 30_000;
const MAX_SEEN_IDS = 250;

export function computeBackoffDelayMs(
  attempt: number,
  baseMs = DEFAULT_BASE_RECONNECT_MS,
  maxMs = DEFAULT_MAX_RECONNECT_MS,
  jitterRatio = 0,
): number {
  const safeAttempt = Math.max(0, Math.floor(attempt));
  const rawDelay = Math.min(maxMs, baseMs * 2 ** safeAttempt);
  const clampedJitter = Math.max(0, Math.min(1, jitterRatio));
  return Math.round(rawDelay + Math.min(250, rawDelay * 0.2) * clampedJitter);
}

export function buildRealtimeEventsUrl(params: {
  mode: "sse" | "json";
  channel?: string;
  locationId?: string;
  since?: string | null;
}): string {
  const search = new URLSearchParams();
  if (params.mode === "json") {
    search.set("mode", "json");
  }
  if (params.channel) {
    search.set("channel", params.channel);
  }
  if (params.locationId) {
    search.set("locationId", params.locationId);
  }
  if (params.since) {
    search.set("since", params.since);
  }
  const qs = search.toString();
  return qs ? `/api/realtime/events?${qs}` : "/api/realtime/events";
}

function isValidRealtimeEvent(value: unknown): value is BranchRealtimeEvent {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<BranchRealtimeEvent>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.organizationId === "string" &&
    typeof candidate.locationId === "string" &&
    typeof candidate.channel === "string" &&
    typeof candidate.eventType === "string" &&
    typeof candidate.createdAt === "string" &&
    typeof candidate.payload === "object" &&
    candidate.payload !== null
  );
}

export function useBranchRealtime({
  channel,
  locationId,
  onEvent,
  enabled = true,
  initialSince,
  baseReconnectMs = DEFAULT_BASE_RECONNECT_MS,
  maxReconnectMs = DEFAULT_MAX_RECONNECT_MS,
}: UseBranchRealtimeOptions): UseBranchRealtimeResult {
  const [status, setStatus] = useState<RealtimeConnectionStatus>(
    enabled ? "connecting" : "idle",
  );
  const [lastEventAt, setLastEventAt] = useState<string | null>(null);
  const [reconnectAttempt, setReconnectAttempt] = useState(0);

  const onEventRef = useRef(onEvent);
  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  const lastCursorRef = useRef<string | null>(initialSince ?? null);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const attemptRef = useRef(0);
  const disposedRef = useRef(false);

  const recordAndDispatchEvent = useCallback((event: BranchRealtimeEvent) => {
    const seen = seenIdsRef.current;
    if (seen.has(event.id)) {
      return;
    }
    seen.add(event.id);
    if (seen.size > MAX_SEEN_IDS) {
      const oldest = seen.values().next().value;
      if (oldest !== undefined) {
        seen.delete(oldest);
      }
    }

    if (!lastCursorRef.current || event.createdAt >= lastCursorRef.current) {
      lastCursorRef.current = event.createdAt;
    }
    setLastEventAt(event.createdAt);
    onEventRef.current(event);
  }, []);

  const fetchJsonCatchUp = useCallback(async () => {
    if (!enabled || typeof window === "undefined") return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setStatus("offline");
      return;
    }

    try {
      const url = buildRealtimeEventsUrl({
        mode: "json",
        channel,
        locationId,
        since: lastCursorRef.current,
      });
      const response = await fetch(url, {
        method: "GET",
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!response.ok) return;

      const data = (await response.json()) as JsonEventsResponse;
      if (Array.isArray(data.events)) {
        for (const item of data.events) {
          if (isValidRealtimeEvent(item)) {
            recordAndDispatchEvent(item);
          }
        }
      }
      if (typeof data.serverTime === "string" && !lastCursorRef.current) {
        lastCursorRef.current = data.serverTime;
      }
    } catch {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setStatus("offline");
      }
    }
  }, [channel, enabled, locationId, recordAndDispatchEvent]);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") {
      return;
    }

    disposedRef.current = false;
    attemptRef.current = 0;

    const clearReconnectTimer = (): void => {
      if (reconnectTimerRef.current !== null) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
    };

    const closeEventSource = (): void => {
      if (eventSourceRef.current !== null) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
    };

    const connect = (): void => {
      if (disposedRef.current) return;
      clearReconnectTimer();
      closeEventSource();

      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setStatus("offline");
        return;
      }

      if (typeof EventSource === "undefined") {
        void fetchJsonCatchUp();
        return;
      }

      setStatus(attemptRef.current > 0 ? "reconnecting" : "connecting");

      const url = buildRealtimeEventsUrl({
        mode: "sse",
        channel,
        locationId,
        since: lastCursorRef.current,
      });
      const es = new EventSource(url, { withCredentials: true });
      eventSourceRef.current = es;

      es.onopen = () => {
        if (disposedRef.current) return;
        attemptRef.current = 0;
        setReconnectAttempt(0);
        setStatus("connected");
      };

      es.addEventListener("ready", (rawEvent) => {
        if (disposedRef.current) return;
        try {
          const parsed = JSON.parse((rawEvent as MessageEvent<string>).data) as {
            serverTime?: string;
          };
          if (typeof parsed.serverTime === "string" && !lastCursorRef.current) {
            lastCursorRef.current = parsed.serverTime;
          }
        } catch {
          // Ignore malformed ready payload
        }
      });

      es.onmessage = (messageEvent) => {
        if (disposedRef.current) return;
        try {
          const parsed: unknown = JSON.parse(messageEvent.data);
          if (isValidRealtimeEvent(parsed)) {
            recordAndDispatchEvent(parsed);
          }
        } catch {
          // Ignore malformed event payloads
        }
      };

      es.onerror = () => {
        if (disposedRef.current) return;
        closeEventSource();

        if (typeof navigator !== "undefined" && navigator.onLine === false) {
          setStatus("offline");
          return;
        }

        const currentAttempt = attemptRef.current;
        const delayMs = computeBackoffDelayMs(
          currentAttempt,
          baseReconnectMs,
          maxReconnectMs,
          Math.random(),
        );
        attemptRef.current = currentAttempt + 1;
        setReconnectAttempt(attemptRef.current);
        setStatus("reconnecting");

        reconnectTimerRef.current = setTimeout(() => {
          connect();
        }, delayMs);
      };
    };

    const handleVisibilityChange = (): void => {
      if (document.visibilityState !== "visible" || disposedRef.current) {
        return;
      }
      void fetchJsonCatchUp();
      if (
        eventSourceRef.current === null ||
        eventSourceRef.current.readyState === EventSource.CLOSED
      ) {
        attemptRef.current = 0;
        setReconnectAttempt(0);
        connect();
      }
    };

    const handleOnline = (): void => {
      if (disposedRef.current) return;
      void fetchJsonCatchUp();
      attemptRef.current = 0;
      setReconnectAttempt(0);
      connect();
    };

    const handleOffline = (): void => {
      if (disposedRef.current) return;
      clearReconnectTimer();
      closeEventSource();
      setStatus("offline");
    };

    const initTimer = setTimeout(() => {
      setReconnectAttempt(0);
      connect();
    }, 0);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      disposedRef.current = true;
      clearTimeout(initTimer);
      clearReconnectTimer();
      closeEventSource();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [
    baseReconnectMs,
    channel,
    enabled,
    fetchJsonCatchUp,
    locationId,
    maxReconnectMs,
    recordAndDispatchEvent,
  ]);

  return {
    status: enabled ? status : "idle",
    lastEventAt,
    reconnectAttempt: enabled ? reconnectAttempt : 0,
    syncNow: fetchJsonCatchUp,
  };
}
