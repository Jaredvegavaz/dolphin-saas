import { createECDH, hkdfSync } from "node:crypto";

export interface PushKeys {
  publicKey: string;
  privateKey: string;
}

const FALLBACK_SUBJECT = "https://dolphin.invalid";

/**
 * Keys that prove to Apple and Google that an alert comes from Dolphin. They are derived from the
 * secret the server already has, so there is nothing else to configure. If that secret changes,
 * each phone connects again by itself the next time it opens Dolphin.
 */
export function getPushKeys(secret = process.env.BETTER_AUTH_SECRET): PushKeys | null {
  if (!secret || secret.length < 16) return null;
  const privateKey = Buffer.from(hkdfSync("sha256", secret, "dolphin", "ready-alert-push-v1", 32));
  const curve = createECDH("prime256v1");
  curve.setPrivateKey(privateKey);
  return {
    publicKey: curve.getPublicKey().toString("base64url"),
    privateKey: privateKey.toString("base64url"),
  };
}

/** Apple rejects a contact address that is not https. */
export function getPushSubject(appUrl = process.env.NEXT_PUBLIC_APP_URL): string {
  return appUrl?.startsWith("https://") ? appUrl : FALLBACK_SUBJECT;
}
