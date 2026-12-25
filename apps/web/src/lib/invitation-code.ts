import { createHash, randomInt } from "node:crypto";

/** No 0/O, 1/I/L or U: people dictate and type these codes. */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const CODE_LENGTH = 10;

export function normalizeInvitationCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Only this digest is stored. `deploy/invitar.sh` computes the same one. */
export function hashInvitationCode(raw: string): string {
  return createHash("sha256").update(normalizeInvitationCode(raw), "utf8").digest("hex");
}

export function generateInvitationCode(): string {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i += 1) code += ALPHABET[randomInt(ALPHABET.length)];
  return `${code.slice(0, 5)}-${code.slice(5)}`;
}
