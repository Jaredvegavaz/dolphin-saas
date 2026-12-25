import { notFound } from "next/navigation";
import { getServerSession } from "./session";

/**
 * People who run Dolphin itself, listed in PLATFORM_ADMIN_EMAILS. An address cannot be
 * taken by somebody else: creating an account needs an invitation issued for that address.
 */
export function isPlatformAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const admins = (process.env.PLATFORM_ADMIN_EMAILS ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  return admins.includes(email.trim().toLowerCase());
}

export async function getPlatformAdmin(): Promise<{ email: string } | null> {
  const session = await getServerSession();
  return session && isPlatformAdminEmail(session.user.email)
    ? { email: session.user.email }
    : null;
}

/** For pages: anybody else sees "not found", as if the page did not exist. */
export async function requirePlatformAdmin(): Promise<{ email: string }> {
  return (await getPlatformAdmin()) ?? notFound();
}
