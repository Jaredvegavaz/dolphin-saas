import { createHash, randomBytes } from "node:crypto";

export interface GeneratedTrackingToken {
  rawToken: string;
  tokenHash: string;
}

/**
 * Generates a 32-byte cryptographically random URL-safe tracking token and its
 * SHA-256 hex digest. Only `tokenHash` is persisted in `PublicOrderTrackingToken`.
 */
export function generatePublicTrackingToken(): GeneratedTrackingToken {
  const rawToken = randomBytes(32).toString("base64url");
  return {
    rawToken,
    tokenHash: hashTrackingToken(rawToken),
  };
}

/**
 * Computes the SHA-256 hex digest for a raw tracking token.
 * Throws if the token is empty after trimming.
 */
export function hashTrackingToken(rawToken: string): string {
  const normalized = rawToken.trim();
  if (!normalized) {
    throw new Error("Tracking token cannot be empty");
  }
  return createHash("sha256").update(normalized, "utf8").digest("hex");
}

/**
 * Validates basic URL-safe token shape before hashing/querying to reject trivial garbage early.
 */
export function isValidTrackingTokenShape(rawToken: string): boolean {
  const trimmed = rawToken.trim();
  return /^[A-Za-z0-9_-]{32,128}$/.test(trimmed);
}

/**
 * Generates a high-entropy HMAC webhook signing secret for delivery platform webhooks.
 */
export function generateDeliveryWebhookSecret(): string {
  return `whsec_${randomBytes(24).toString("hex")}`;
}

export function maskWebhookSecret(secret: string | null): string | null {
  if (!secret || secret.length < 8) return null;
  const prefix = secret.slice(0, Math.min(6, secret.length));
  const suffix = secret.slice(-4);
  return `${prefix}••••••••${suffix}`;
}

/**
 * Normalizes Mexican and international phone strings into E.164 where possible.
 * Returns null when fewer than 10 digits are present.
 */
export function normalizeMxPhoneToE164(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) {
    return null;
  }
  if (!hasPlus && digits.length === 10) {
    return `+52${digits}`;
  }
  if (!hasPlus && digits.length === 12 && digits.startsWith("52")) {
    return `+${digits}`;
  }
  return `+${digits}`;
}
