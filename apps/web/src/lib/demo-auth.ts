import { hashPassword } from "better-auth/crypto";
import {
  createId,
  DEMO_ORGANIZATION_SLUG,
  prisma,
  withTenantTransaction,
} from "@dolphin/db";
import { hashEmployeePin } from "./operator-pin";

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

export function isDemoAccessEnabled(): boolean {
  return process.env.NODE_ENV !== "production";
}

/**
 * In non-production environments, provisions initial Better Auth credential rows
 * and default Argon2 employee PINs for seeded Casa Marea Demo users that lack them.
 * Never bypasses existing password verification.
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

  await withTenantTransaction(
    { organizationId: demoMembership.organization.id, userId: user.id },
    async (tx) => {
      const employeesWithoutPin = await tx.employee.findMany({
        where: {
          pinHash: null,
          badgeCode: { in: Object.keys(DEMO_BADGE_PINS) },
        },
        select: { id: true, badgeCode: true },
      });

      for (const emp of employeesWithoutPin) {
        const defaultPin = emp.badgeCode ? DEMO_BADGE_PINS[emp.badgeCode] : undefined;
        if (!defaultPin) continue;
        const pinHash = await hashEmployeePin(defaultPin);
        await tx.employee.update({
          where: { id: emp.id },
          data: { pinHash },
        });
      }
    },
  );
}
