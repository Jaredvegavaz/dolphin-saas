import { LIVE_TOPICS } from "@dolphin/db/live";
import { z } from "zod";

export const REALTIME_CHANNEL_MAX_LENGTH = 64;
export const REALTIME_EVENT_TYPE_MAX_LENGTH = 96;

export const RealtimeEventInputSchema = z.object({
  channel: z.string().trim().min(1).max(REALTIME_CHANNEL_MAX_LENGTH),
  eventType: z.string().trim().min(1).max(REALTIME_EVENT_TYPE_MAX_LENGTH),
  entityId: z.string().trim().min(1).optional(),
  payload: z.record(z.string(), z.unknown()),
});

export type PublishBranchEventInput = z.infer<typeof RealtimeEventInputSchema>;

export interface BranchRealtimeEvent {
  id: string;
  organizationId: string;
  locationId: string;
  channel: string;
  eventType: string;
  entityId: string | null;
  payload: Record<string, unknown>;
  createdAt: string;
}

export const RealtimeQuerySchema = z.object({
  mode: z.enum(["sse", "json"]).default("sse"),
  channel: z.string().trim().min(1).max(REALTIME_CHANNEL_MAX_LENGTH).optional(),
  locationId: z.string().trim().min(1).optional(),
  since: z
    .string()
    .trim()
    .min(1)
    .refine((value) => !Number.isNaN(Date.parse(value)), {
      message: "Parámetro 'since' inválido; debe ser fecha ISO-8601.",
    })
    .optional(),
  /** What a live stream announces, separated by commas. */
  topics: z
    .string()
    .default("orders")
    .transform((value) => value.split(","))
    .pipe(z.array(z.enum(LIVE_TOPICS)).min(1)),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});

export type RealtimeQueryParams = z.infer<typeof RealtimeQuerySchema>;

export function normalizeRealtimePayload(
  raw: unknown,
): Record<string, unknown> {
  if (typeof raw === "object" && raw !== null && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  return { value: raw ?? null };
}

export function serializeRealtimeEventRow(row: {
  id: string;
  organizationId: string;
  locationId: string;
  channel: string;
  eventType: string;
  entityId: string | null;
  payloadJson: unknown;
  createdAt: Date;
}): BranchRealtimeEvent {
  return {
    id: row.id,
    organizationId: row.organizationId,
    locationId: row.locationId,
    channel: row.channel,
    eventType: row.eventType,
    entityId: row.entityId,
    payload: normalizeRealtimePayload(row.payloadJson),
    createdAt: row.createdAt.toISOString(),
  };
}
