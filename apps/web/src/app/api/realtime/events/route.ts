import { NextResponse } from "next/server";
import { getTenantDb } from "@dolphin/db";
import {
  RealtimeQuerySchema,
  serializeRealtimeEventRow,
} from "../../../../lib/realtime/types";
import { getRealtimeApiContext } from "../_auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// On serverless hosts (Vercel) the stream ends at this limit; the client
// reconnects (with its `since` cursor, or the KDS periodic refresh), so no
// event is lost.
export const maxDuration = 300;

const SSE_POLL_INTERVAL_MS = 2_000;
const SSE_HEARTBEAT_INTERVAL_MS = 15_000;
const SSE_POLL_BATCH_SIZE = 100;

function extractQueryInput(url: URL): Record<string, string> {
  const result: Record<string, string> = {};
  for (const key of ["mode", "channel", "locationId", "since", "limit"] as const) {
    const value = url.searchParams.get(key);
    if (value !== null && value.trim() !== "") {
      result[key] = value;
    }
  }
  return result;
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const parsed = RealtimeQuerySchema.safeParse(extractQueryInput(url));

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Parámetros de consulta inválidos",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const { mode, channel, locationId, since, limit } = parsed.data;
  const authResult = await getRealtimeApiContext(locationId);
  if (!authResult.ok) {
    return authResult.response;
  }

  const { ctx } = authResult;
  const db = getTenantDb(ctx.tenantCtx);

  if (mode === "json") {
    const sinceDate = since ? new Date(since) : null;
    const rows = sinceDate
      ? await db.realtimeEvent.findMany({
          where: {
            locationId: ctx.locationId,
            ...(channel ? { channel } : {}),
            createdAt: { gt: sinceDate },
          },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          take: limit,
        })
      : [
          ...(await db.realtimeEvent.findMany({
            where: {
              locationId: ctx.locationId,
              ...(channel ? { channel } : {}),
            },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            take: limit,
          })),
        ].reverse();

    return NextResponse.json(
      {
        organizationId: ctx.organizationId,
        locationId: ctx.locationId,
        channel: channel ?? null,
        serverTime: new Date().toISOString(),
        events: rows.map(serializeRealtimeEventRow),
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  }

  const encoder = new TextEncoder();
  let cleanupStream: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      let polling = false;
      let cursorTime = since ? new Date(since) : new Date();
      let seenAtCursorIds = new Set<string>();
      let lastActivityAt = Date.now();
      let pollTimer: ReturnType<typeof setInterval> | null = null;
      let heartbeatTimer: ReturnType<typeof setInterval> | null = null;

      const safeEnqueue = (chunk: string): void => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };

      const cleanup = (): void => {
        if (closed) return;
        closed = true;
        if (pollTimer !== null) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
        if (heartbeatTimer !== null) {
          clearInterval(heartbeatTimer);
          heartbeatTimer = null;
        }
        request.signal.removeEventListener("abort", cleanup);
        try {
          controller.close();
        } catch {
          // Stream already closed
        }
      };

      cleanupStream = cleanup;

      if (request.signal.aborted) {
        cleanup();
        return;
      }

      request.signal.addEventListener("abort", cleanup, { once: true });

      const pollOnce = async (): Promise<void> => {
        if (closed || polling) return;
        polling = true;
        try {
          const rows = await db.realtimeEvent.findMany({
            where: {
              locationId: ctx.locationId,
              ...(channel ? { channel } : {}),
              createdAt: { gte: cursorTime },
            },
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            take: SSE_POLL_BATCH_SIZE,
          });

          if (closed) return;

          const cursorMs = cursorTime.getTime();
          for (const row of rows) {
            const rowMs = row.createdAt.getTime();
            if (rowMs === cursorMs && seenAtCursorIds.has(row.id)) {
              continue;
            }
            if (rowMs > cursorTime.getTime()) {
              cursorTime = row.createdAt;
              seenAtCursorIds = new Set([row.id]);
            } else {
              seenAtCursorIds.add(row.id);
            }

            const event = serializeRealtimeEventRow(row);
            safeEnqueue(`id: ${event.id}\ndata: ${JSON.stringify(event)}\n\n`);
            lastActivityAt = Date.now();
          }
        } catch {
          if (!closed) {
            safeEnqueue(`: poll-retry\n\n`);
          }
        } finally {
          polling = false;
        }
      };

      safeEnqueue(
        `event: ready\ndata: ${JSON.stringify({
          serverTime: new Date().toISOString(),
          organizationId: ctx.organizationId,
          locationId: ctx.locationId,
          channel: channel ?? null,
        })}\n\n`,
      );

      if (since) {
        void pollOnce();
      }

      pollTimer = setInterval(() => {
        void pollOnce();
      }, SSE_POLL_INTERVAL_MS);

      heartbeatTimer = setInterval(() => {
        if (closed) return;
        if (Date.now() - lastActivityAt >= SSE_HEARTBEAT_INTERVAL_MS) {
          safeEnqueue(`: keepalive\n\n`);
          lastActivityAt = Date.now();
        }
      }, SSE_HEARTBEAT_INTERVAL_MS);
    },
    cancel() {
      cleanupStream?.();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
