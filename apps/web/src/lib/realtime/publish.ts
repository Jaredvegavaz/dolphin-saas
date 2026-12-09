import {
  getTenantDb,
  type Prisma,
  type TenantContext,
  type TenantDbClient,
} from "@dolphin/db";
import {
  RealtimeEventInputSchema,
  serializeRealtimeEventRow,
  type BranchRealtimeEvent,
  type PublishBranchEventInput,
} from "./types";

export interface PublishBranchEventDeps {
  db?: TenantDbClient;
  fetchFn?: typeof fetch;
  env?: {
    SUPABASE_URL?: string;
    SUPABASE_SERVICE_ROLE_KEY?: string;
  };
}

function resolveSupabaseConfig(envOverride?: PublishBranchEventDeps["env"]): {
  url: string;
  serviceRoleKey: string;
} | null {
  const envSource = envOverride ?? process.env;
  const rawUrl = envSource.SUPABASE_URL?.trim();
  const rawKey = envSource.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!rawUrl || !rawKey) {
    return null;
  }

  return {
    url: rawUrl.replace(/\/+$/, ""),
    serviceRoleKey: rawKey,
  };
}

function broadcastToSupabaseNonBlocking(
  event: BranchRealtimeEvent,
  config: { url: string; serviceRoleKey: string },
  fetchFn: typeof fetch,
): void {
  const endpoint = `${config.url}/realtime/v1/api/broadcast`;
  const topic = `branch:${event.organizationId}:${event.locationId}:${event.channel}`;
  const signal =
    typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
      ? AbortSignal.timeout(2500)
      : undefined;

  void fetchFn(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: config.serviceRoleKey,
      Authorization: `Bearer ${config.serviceRoleKey}`,
    },
    body: JSON.stringify({
      messages: [
        {
          topic,
          event: event.eventType,
          payload: event,
        },
      ],
    }),
    ...(signal ? { signal } : {}),
  }).catch(() => undefined);
}

/**
 * Persists a tenant-scoped RealtimeEvent row via `getTenantDb(ctx)` and
 * optionally fires a non-blocking Supabase Realtime HTTP broadcast when
 * `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are configured.
 */
export async function publishBranchEvent(
  ctx: TenantContext,
  input: PublishBranchEventInput,
  deps?: PublishBranchEventDeps,
): Promise<BranchRealtimeEvent> {
  const locationId = ctx.locationId?.trim();
  if (!locationId) {
    throw new Error("publishBranchEvent requires ctx.locationId");
  }

  const parsed = RealtimeEventInputSchema.parse(input);
  const db = deps?.db ?? getTenantDb(ctx);

  const sanitizedPayload = JSON.parse(
    JSON.stringify(parsed.payload),
  ) as Prisma.InputJsonValue;

  const created = await db.realtimeEvent.create({
    data: {
      organizationId: ctx.organizationId,
      locationId,
      channel: parsed.channel,
      eventType: parsed.eventType,
      entityId: parsed.entityId ?? null,
      payloadJson: sanitizedPayload,
    },
  });

  const serialized = serializeRealtimeEventRow(created);

  const supabaseConfig = resolveSupabaseConfig(deps?.env);
  if (supabaseConfig) {
    broadcastToSupabaseNonBlocking(
      serialized,
      supabaseConfig,
      deps?.fetchFn ?? fetch,
    );
  }

  return serialized;
}
