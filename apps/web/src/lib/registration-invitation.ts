import { createId, prisma } from "@dolphin/db";
import { INVITATION_VALID_DAYS } from "./founder-terms";
import { generateInvitationCode, hashInvitationCode } from "./invitation-code";

/** Replaces any unused code of that address, so only the latest one works. */
export async function issueRegistrationInvitation(email: string): Promise<string> {
  const code = generateInvitationCode();
  const expiresAt = new Date(Date.now() + INVITATION_VALID_DAYS * 24 * 60 * 60 * 1000);
  await prisma.$transaction([
    prisma.registrationInvitation.deleteMany({ where: { email, usedAt: null } }),
    prisma.registrationInvitation.create({
      data: { id: createId(), codeHash: hashInvitationCode(code), email, expiresAt },
    }),
  ]);
  return code;
}

/**
 * Marks the code as used in one step, so two simultaneous sign-ups cannot share it.
 * Returns how to give it back when the account could not be created, or null if invalid.
 */
export async function claimRegistrationInvitation(
  code: string,
  email: string,
): Promise<{ release: () => Promise<void> } | null> {
  const codeHash = hashInvitationCode(code);
  const now = new Date();
  const { count } = await prisma.registrationInvitation.updateMany({
    where: { codeHash, email, usedAt: null, expiresAt: { gt: now } },
    data: { usedAt: now },
  });
  if (count !== 1) return null;
  return {
    release: async () => {
      await prisma.registrationInvitation.updateMany({
        where: { codeHash, usedAt: now },
        data: { usedAt: null },
      });
    },
  };
}
