import { hashPassword } from "better-auth/crypto";
import {
  createId,
  DEMO_ORGANIZATION_SLUG,
  prisma,
  withTenantTransaction,
} from "@dolphin/db";
import { hashEmployeePin, verifyEmployeePin } from "./operator-pin";
import { computePinLookupHash } from "./staff-session";

export const DEMO_DEFAULT_PASSWORD = "DolphinDemo2026!";

export interface DemoAccountPreset {
  email: string;
  name: string;
  roleLabel: string;
  pin?: string;
}

export const DEMO_ACCOUNT_PRESETS: readonly DemoAccountPreset[] = [
  {
    email: "sofia@casamarea.mx",
    name: "Sofía Mendoza",
    roleLabel: "Propietaria",
  },
  {
    email: "carlos@casamarea.mx",
    name: "Carlos Herrera",
    roleLabel: "Gerente",
    pin: "1234",
  },
  {
    email: "valeria@casamarea.mx",
    name: "Valeria Cruz",
    roleLabel: "Cajera",
    pin: "2345",
  },
  {
    email: "mateo@casamarea.mx",
    name: "Mateo Ruiz",
    roleLabel: "Mesero",
    pin: "3456",
  },
  {
    email: "elena@casamarea.mx",
    name: "Elena Morales",
    roleLabel: "Cocina",
    pin: "4567",
  },
];

const DEMO_BADGE_PINS: Record<string, string> = {
  "CM-MGR-01": "1234",
  "CM-CSH-01": "2345",
  "CM-RST-01": "5678",
  "CM-WTR-01": "3456",
  "CM-KIT-01": "4567",
  "CM-TJ-MGR-01": "1111",
  "CM-TJ-CSH-01": "2222",
};

/** On this machine, and on Vercel previews that have their own demo database. */
export function isDemoAccessEnabled(): boolean {
  if (process.env.NODE_ENV !== "production") return true;
  return process.env.VERCEL_ENV === "preview" && process.env.DEMO_DATABASE === "1";
}

/**
 * Where demo access is enabled, ensures seeded Casa Marea Demo employees have
 * Argon2 PIN hashes and O(1) pinLookupHash digests populated so `/acceso/casa-marea-demo`
 * and `/login` work immediately even before an owner signs in by email.
 */
export async function ensureDemoStaffPins(
  organizationId?: string,
  actorUserId?: string,
): Promise<void> {
  if (!isDemoAccessEnabled()) {
    return;
  }

  let targetOrgId = organizationId;
  if (!targetOrgId) {
    const org = await prisma.organization.findUnique({
      where: { slug: DEMO_ORGANIZATION_SLUG },
      select: { id: true },
    });
    if (!org) return;
    targetOrgId = org.id;
  }

  await withTenantTransaction(
    {
      organizationId: targetOrgId,
      ...(actorUserId ? { userId: actorUserId } : {}),
    },
    async (tx) => {
      const demoEmployees = await tx.employee.findMany({
        where: {
          badgeCode: { in: Object.keys(DEMO_BADGE_PINS) },
          OR: [{ pinHash: null }, { pinLookupHash: null }],
        },
        select: {
          id: true,
          badgeCode: true,
          pinHash: true,
          pinLookupHash: true,
        },
      });

      for (const emp of demoEmployees) {
        const defaultPin = emp.badgeCode
          ? DEMO_BADGE_PINS[emp.badgeCode]
          : undefined;
        if (!defaultPin) continue;

        const lookupHash = computePinLookupHash(targetOrgId, defaultPin);

        if (emp.pinHash === null) {
          const conflict = await tx.employee.findFirst({
            where: { pinLookupHash: lookupHash, id: { not: emp.id } },
            select: { id: true },
          });
          if (conflict) continue;

          const pinHash = await hashEmployeePin(defaultPin);
          await tx.employee.update({
            where: { id: emp.id },
            data: { pinHash, pinLookupHash: lookupHash },
          });
        } else if (emp.pinLookupHash === null) {
          const matchesDefault = await verifyEmployeePin(
            emp.pinHash,
            defaultPin,
          );
          if (!matchesDefault) continue;

          const conflict = await tx.employee.findFirst({
            where: { pinLookupHash: lookupHash, id: { not: emp.id } },
            select: { id: true },
          });
          if (conflict) continue;

          await tx.employee.update({
            where: { id: emp.id },
            data: { pinLookupHash: lookupHash },
          });
        }
      }
    },
  );
}

/**
 * Where demo access is enabled, provisions initial Better Auth credential rows
 * and default Argon2 employee PINs + lookup hashes for seeded Casa Marea Demo users.
 */
export async function ensureDemoUserCredential(email: string): Promise<void> {
  if (!isDemoAccessEnabled()) {
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: {
      accounts: {
        where: { providerId: "credential" },
        select: { id: true },
      },
      members: {
        include: {
          organization: {
            select: { id: true, slug: true },
          },
        },
      },
    },
  });

  if (!user) {
    return;
  }

  const demoMembership = user.members.find(
    (member) => member.organization.slug === DEMO_ORGANIZATION_SLUG,
  );
  if (!demoMembership) {
    return;
  }

  if (user.accounts.length === 0) {
    const hashedPassword = await hashPassword(DEMO_DEFAULT_PASSWORD);
    await prisma.account.create({
      data: {
        id: createId(),
        accountId: user.id,
        providerId: "credential",
        userId: user.id,
        password: hashedPassword,
      },
    });
  }

  await ensureDemoStaffPins(demoMembership.organization.id, user.id);
}
