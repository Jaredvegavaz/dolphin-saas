import { NextResponse } from "next/server";
import { getTenantDb } from "@dolphin/db";
import {
  RealtimeQuerySchema,
  serializeRealtimeEventRow,
} from "../../../../lib/realtime/types";
import { createLiveStream } from "../../../../lib/realtime/live-stream";
import { getRealtimeApiContext } from "../_auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// On serverless hosts the stream ends at this limit; the screen reconnects and refreshes.
export const maxDuration = 300;

function extractQueryInput(url: URL): Record<string, string> {
  const result: Record<string, string> = {};
  for (const key of ["mode", "channel", "locationId", "since", "limit", "topics"] as const) {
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

  const { mode, channel, locationId, since, limit, topics } = parsed.data;
  const authResult = await getRealtimeApiContext(locationId);
  if (!authResult.ok) {
    return authResult.response;
  }

  const { ctx } = authResult;

  if (mode === "json") {
    const db = getTenantDb(ctx.tenantCtx);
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

  return createLiveStream(request, ctx.locationId, topics);
}
