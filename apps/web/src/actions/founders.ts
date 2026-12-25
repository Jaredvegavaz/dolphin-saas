"use server";

import { headers } from "next/headers";
import { createId, prisma } from "@dolphin/db";
import { APPLICATION_LIMIT, takeAttempt } from "@/lib/attempt-limit";
import { extractClientIp } from "@/lib/client-ip";
import { FOUNDER_TERMS_VERSION } from "@/lib/founder-terms";
import { founderApplicationSchema, type FounderApplicationInput } from "@/schemas/founders";

export type FounderApplicationResult = { ok: true } | { ok: false; error: string };

export async function submitFounderApplicationAction(
  rawInput: FounderApplicationInput,
): Promise<FounderApplicationResult> {
  const parsed = founderApplicationSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa los datos" };
  }

  const attempt = takeAttempt(APPLICATION_LIMIT, extractClientIp(await headers()));
  if (!attempt.ok) return attempt;

  const { restaurantName, contactName, phone, email, city, branchCount, currentSystem, notes } =
    parsed.data;
  try {
    // A repeated address keeps the first application and gets the same answer, so nobody
    // can overwrite it or find out who applied.
    await prisma.founderApplication.createMany({
      data: [
        {
          id: createId(),
          restaurantName,
          contactName,
          phone,
          email,
          city,
          branchCount,
          currentSystem,
          notes,
          acceptedTermsVersion: FOUNDER_TERMS_VERSION,
        },
      ],
      skipDuplicates: true,
    });
    return { ok: true };
  } catch {
    return { ok: false, error: "No pudimos guardar tu solicitud. Intenta de nuevo." };
  }
}
