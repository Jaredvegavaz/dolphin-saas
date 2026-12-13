import { createHmac, timingSafeEqual } from "node:crypto";

const HEX_SHA256_REGEX = /^[0-9a-f]{64}$/;

/**
 * Computes the hex-encoded HMAC-SHA256 digest of a raw webhook payload body.
 */
export function computeDeliveryWebhookSignature(
  rawBody: string,
  secret: string,
): string {
  return createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
}

/**
 * Verifies `x-dolphin-signature` (accepting raw 64-char hex or `sha256=<hex>`)
 * against the branch `StorefrontConfig.deliveryWebhookSecret` using `timingSafeEqual`.
 */
export function verifyDeliveryWebhookSignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  secret: string | null | undefined,
): boolean {
  if (!secret || secret.trim().length === 0) {
    return false;
  }
  if (!signatureHeader || signatureHeader.trim().length === 0) {
    return false;
  }

  const normalizedSig = signatureHeader
    .trim()
    .replace(/^sha256=/i, "")
    .toLowerCase();

  if (!HEX_SHA256_REGEX.test(normalizedSig)) {
    return false;
  }

  const expectedHex = computeDeliveryWebhookSignature(rawBody, secret);
  const providedBuf = Buffer.from(normalizedSig, "hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");

  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }

  return timingSafeEqual(providedBuf, expectedBuf);
}
