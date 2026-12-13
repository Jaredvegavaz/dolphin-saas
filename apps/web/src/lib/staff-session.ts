import { createHmac, timingSafeEqual } from "node:crypto";
import type { EmployeePosRole, MemberRole } from "@dolphin/db";
import { z } from "zod";

export const STAFF_SESSION_COOKIE_NAME = "dolphin_staff_session";
export const STAFF_SESSION_TTL_SECONDS = 60 * 60 * 12;

export const PIN_RATE_LIMIT_MAX_ATTEMPTS = 10;
export const PIN_RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
const MAX_RATE_LIMIT_KEYS = 4096;

const DEV_TEST_FALLBACK_SECRET =
  "dolphin-dev-operator-pin-hmac-secret-do-not-use-in-prod-000000";

export const StaffSessionPayloadSchema = z.object({
  employeeId: z.string().min(1),
  organizationId: z.string().min(1),
  locationId: z.string().min(1),
  sessionVersion: z.number().int().positive(),
  exp: z.number().int().positive(),
});

export type StaffSessionPayload = z.infer<typeof StaffSessionPayloadSchema>;

export class PinLoginRateLimitError extends Error {
  readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number) {
    super(
      `Demasiados intentos fallidos. Espera ${retryAfterSeconds} segundos antes de intentar de nuevo.`,
    );
    this.name = "PinLoginRateLimitError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function resolveSigningSecret(explicitSecret?: string): string {
  if (explicitSecret && explicitSecret.trim().length >= 16) {
    return explicitSecret.trim();
  }
  const fromEnv =
    process.env.BETTER_AUTH_SECRET?.trim() ||
    process.env.OPERATOR_PIN_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 16) {
    return fromEnv;
  }
  const isBuildPhase = process.env.NEXT_PHASE === "phase-production-build";
  if (process.env.NODE_ENV === "production" && !isBuildPhase) {
    throw new Error(
      "BETTER_AUTH_SECRET or OPERATOR_PIN_SECRET is required in production.",
    );
  }
  return DEV_TEST_FALLBACK_SECRET;
}

function encodeBase64Url(input: string): string {
  return Buffer.from(input, "utf8").toString("base64url");
}

function decodeBase64Url(input: string): string {
  return Buffer.from(input, "base64url").toString("utf8");
}

function signEncodedPayload(encodedPayload: string, secret: string): string {
  return createHmac("sha256", secret).update(encodedPayload).digest("base64url");
}

/**
 * Deterministic HMAC-SHA256 hex digest scoped by organizationId for O(1) indexed
 * employee PIN lookup and per-organization PIN uniqueness enforcement.
 */
export function computePinLookupHash(
  organizationId: string,
  pin: string,
  secret?: string,
): string {
  const resolvedSecret = resolveSigningSecret(secret);
  return createHmac("sha256", resolvedSecret)
    .update(`${organizationId}:${pin}`)
    .digest("hex");
}

export function signStaffSessionCookie(
  payload: StaffSessionPayload,
  secret?: string,
): string {
  const parsed = StaffSessionPayloadSchema.parse(payload);
  const resolvedSecret = resolveSigningSecret(secret);
  const encodedPayload = encodeBase64Url(JSON.stringify(parsed));
  const signature = signEncodedPayload(encodedPayload, resolvedSecret);
  return `${encodedPayload}.${signature}`;
}

export function verifyStaffSessionCookie(
  raw: string,
  secret?: string,
  nowMs: number = Date.now(),
): StaffSessionPayload | null {
  if (!raw || typeof raw !== "string") {
    return null;
  }
  const parts = raw.split(".");
  if (parts.length !== 2) {
    return null;
  }
  const [encodedPayload, providedSignature] = parts;
  if (!encodedPayload || !providedSignature) {
    return null;
  }

  let expectedSignature: string;
  try {
    expectedSignature = signEncodedPayload(
      encodedPayload,
      resolveSigningSecret(secret),
    );
  } catch {
    return null;
  }

  const providedBuf = Buffer.from(providedSignature, "utf8");
  const expectedBuf = Buffer.from(expectedSignature, "utf8");
  if (
    providedBuf.length !== expectedBuf.length ||
    !timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const rawJson = decodeBase64Url(encodedPayload);
    const parsed = StaffSessionPayloadSchema.safeParse(JSON.parse(rawJson));
    if (!parsed.success) {
      return null;
    }
    if (parsed.data.exp <= Math.floor(nowMs / 1000)) {
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

const POS_TO_MEMBER_ROLE: Record<EmployeePosRole, MemberRole> = {
  MANAGER: "manager",
  CASHIER: "cashier",
  RESTRICTIVE: "waiter",
  SUPERVISED: "waiter",
  KITCHEN: "kitchen",
};

export function mapPosRoleToMemberRole(posRole: EmployeePosRole): MemberRole {
  return POS_TO_MEMBER_ROLE[posRole];
}

const POS_DEFAULT_ROUTE: Record<EmployeePosRole, string> = {
  KITCHEN: "/cocina",
  SUPERVISED: "/meseros",
  RESTRICTIVE: "/meseros",
  CASHIER: "/pos",
  MANAGER: "/app",
};

export function getDefaultRouteForPosRole(posRole: EmployeePosRole): string {
  return POS_DEFAULT_ROUTE[posRole];
}

const pinRateLimitStore = new Map<string, number[]>();

function pruneWindow(timestamps: number[], cutoffMs: number): number[] {
  return timestamps.filter((ts) => ts > cutoffMs);
}

function evictStaleKeys(cutoffMs: number): void {
  if (pinRateLimitStore.size < MAX_RATE_LIMIT_KEYS) {
    return;
  }
  for (const [entryKey, timestamps] of pinRateLimitStore.entries()) {
    const active = pruneWindow(timestamps, cutoffMs);
    if (active.length === 0) {
      pinRateLimitStore.delete(entryKey);
    } else {
      pinRateLimitStore.set(entryKey, active);
    }
  }
  if (pinRateLimitStore.size >= MAX_RATE_LIMIT_KEYS) {
    const firstKey = pinRateLimitStore.keys().next().value;
    if (firstKey !== undefined) {
      pinRateLimitStore.delete(firstKey);
    }
  }
}

export function assertPinLoginRateLimit(
  key: string,
  nowMs: number = Date.now(),
): { remaining: number } {
  const cutoffMs = nowMs - PIN_RATE_LIMIT_WINDOW_MS;
  const active = pruneWindow(pinRateLimitStore.get(key) ?? [], cutoffMs);
  if (active.length === 0) {
    pinRateLimitStore.delete(key);
    return { remaining: PIN_RATE_LIMIT_MAX_ATTEMPTS };
  }
  pinRateLimitStore.set(key, active);

  if (active.length >= PIN_RATE_LIMIT_MAX_ATTEMPTS) {
    const oldest = active[0] ?? nowMs;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + PIN_RATE_LIMIT_WINDOW_MS - nowMs) / 1000),
    );
    throw new PinLoginRateLimitError(retryAfterSeconds);
  }

  return { remaining: PIN_RATE_LIMIT_MAX_ATTEMPTS - active.length };
}

export function recordPinLoginFailure(
  key: string,
  nowMs: number = Date.now(),
): number {
  const cutoffMs = nowMs - PIN_RATE_LIMIT_WINDOW_MS;
  evictStaleKeys(cutoffMs);
  const active = pruneWindow(pinRateLimitStore.get(key) ?? [], cutoffMs);
  active.push(nowMs);
  pinRateLimitStore.set(key, active);
  return active.length;
}

export function clearPinLoginRateLimit(key: string): void {
  pinRateLimitStore.delete(key);
}

export function resetAllPinLoginRateLimits(): void {
  pinRateLimitStore.clear();
}

export function extractClientIp(requestHeaders: Headers): string {
  const forwarded = requestHeaders.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = requestHeaders.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown-ip";
}
