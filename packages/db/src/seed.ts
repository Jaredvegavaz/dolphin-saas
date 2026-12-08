import { EmployeePosRole, TaxZone, type PrismaClient } from "@prisma/client";
import { prisma } from "./client";
import type { MemberRole } from "./rbac";

export const DEMO_ORGANIZATION_SLUG = "casa-marea-demo";

interface DemoUserSeed {
  email: string;
  name: string;
  role: MemberRole;
}

interface DemoLocationSeed {
  slug: string;
  name: string;
  phone: string;
  address: string;
  postalCode: string;
  timezone: string;
  taxZone: TaxZone;
  isPrimary: boolean;
  printerWidth: number;
  ticketHeader: string;
  ticketFooter: string;
}

interface DemoEmployeeSeed {
  badgeCode: string;
  fullName: string;
  email: string;
  phone: string;
  locationSlug: string;
  userEmail?: string;
  posRole: EmployeePosRole;
  hourlyRateCents: number;
}

const DEMO_USERS: readonly DemoUserSeed[] = [
  { email: "sofia@casamarea.mx", name: "Sofía Mendoza", role: "owner" },
  { email: "diego@casamarea.mx", name: "Diego Navarro", role: "admin" },
  { email: "carlos@casamarea.mx", name: "Carlos Herrera", role: "manager" },
  { email: "valeria@casamarea.mx", name: "Valeria Cruz", role: "cashier" },
  { email: "mateo@casamarea.mx", name: "Mateo Ruiz", role: "waiter" },
  { email: "elena@casamarea.mx", name: "Elena Morales", role: "kitchen" },
];

const DEMO_LOCATIONS: readonly DemoLocationSeed[] = [
  {
    slug: "roma-norte",
    name: "Roma Norte",
    phone: "+52 55 5511 2233",
    address: "Calle Colima 148, Roma Norte, Cuauhtémoc, Ciudad de México",
    postalCode: "06700",
    timezone: "America/Mexico_City",
    taxZone: TaxZone.GENERAL_16,
    isPrimary: true,
    printerWidth: 80,
    ticketHeader: "Casa Marea Demo — Roma Norte\nRFC: CME240101AB1",
    ticketFooter: "¡Gracias por tu visita! Solicita tu factura dentro del mes en curso.",
  },
  {
    slug: "tijuana-frontera",
    name: "Tijuana Frontera",
    phone: "+52 664 684 9900",
    address: "Blvd. Agua Caliente 1020, Aviación, Tijuana, B.C.",
    postalCode: "22014",
    timezone: "America/Tijuana",
    taxZone: TaxZone.BORDER_8,
    isPrimary: false,
    printerWidth: 80,
    ticketHeader: "Casa Marea Demo — Tijuana Frontera\nRFC: CME240101AB1",
    ticketFooter: "¡Gracias por tu preferencia!",
  },
];

const DEMO_EMPLOYEES: readonly DemoEmployeeSeed[] = [
  {
    badgeCode: "CM-MGR-01",
    fullName: "Carlos Herrera",
    email: "carlos@casamarea.mx",
    phone: "+52 55 5500 1001",
    locationSlug: "roma-norte",
    userEmail: "carlos@casamarea.mx",
    posRole: EmployeePosRole.MANAGER,
    hourlyRateCents: 18500,
  },
  {
    badgeCode: "CM-CSH-01",
    fullName: "Valeria Cruz",
    email: "valeria@casamarea.mx",
    phone: "+52 55 5500 1002",
    locationSlug: "roma-norte",
    userEmail: "valeria@casamarea.mx",
    posRole: EmployeePosRole.CASHIER,
    hourlyRateCents: 12000,
  },
  {
    badgeCode: "CM-RST-01",
    fullName: "Lucía Paredes",
    email: "lucia.paredes@casamarea.mx",
    phone: "+52 55 5500 1003",
    locationSlug: "roma-norte",
    posRole: EmployeePosRole.RESTRICTIVE,
    hourlyRateCents: 10500,
  },
  {
    badgeCode: "CM-WTR-01",
    fullName: "Mateo Ruiz",
    email: "mateo@casamarea.mx",
    phone: "+52 55 5500 1004",
    locationSlug: "roma-norte",
    userEmail: "mateo@casamarea.mx",
    posRole: EmployeePosRole.SUPERVISED,
    hourlyRateCents: 9500,
  },
  {
    badgeCode: "CM-KIT-01",
    fullName: "Elena Morales",
    email: "elena@casamarea.mx",
    phone: "+52 55 5500 1005",
    locationSlug: "roma-norte",
    userEmail: "elena@casamarea.mx",
    posRole: EmployeePosRole.KITCHEN,
    hourlyRateCents: 11500,
  },
  {
    badgeCode: "CM-TJ-MGR-01",
    fullName: "Fernando Beltrán",
    email: "fernando.beltran@casamarea.mx",
    phone: "+52 664 600 2001",
    locationSlug: "tijuana-frontera",
    posRole: EmployeePosRole.MANAGER,
    hourlyRateCents: 19500,
  },
  {
    badgeCode: "CM-TJ-CSH-01",
    fullName: "Andrea Salgado",
    email: "andrea.salgado@casamarea.mx",
    phone: "+52 664 600 2002",
    locationSlug: "tijuana-frontera",
    posRole: EmployeePosRole.CASHIER,
    hourlyRateCents: 13000,
  },
];

export interface SeedResult {
  organizationId: string;
  locationIds: Record<string, string>;
  userIds: Record<string, string>;
  employeeIds: Record<string, string>;
}

/**
 * Idempotent demo seed for Casa Marea Demo (Mexican multi-branch restaurant).
 */
export async function seedDemoData(
  client: PrismaClient = prisma,
): Promise<SeedResult> {
  const organization = await client.organization.upsert({
    where: { slug: DEMO_ORGANIZATION_SLUG },
    update: {
      name: "Casa Marea Demo",
      currencyCode: "MXN",
      timezone: "America/Mexico_City",
      onboardingCompleted: true,
      rfc: "CME240101AB1",
      legalName: "Operadora Gastronómica Casa Marea S.A. de C.V.",
      regimenFiscal: "601",
    },
    create: {
      name: "Casa Marea Demo",
      slug: DEMO_ORGANIZATION_SLUG,
      currencyCode: "MXN",
      timezone: "America/Mexico_City",
      onboardingCompleted: true,
      rfc: "CME240101AB1",
      legalName: "Operadora Gastronómica Casa Marea S.A. de C.V.",
      regimenFiscal: "601",
    },
  });

  const userIds: Record<string, string> = {};
  for (const demoUser of DEMO_USERS) {
    const user = await client.user.upsert({
      where: { email: demoUser.email },
      update: { name: demoUser.name, emailVerified: true },
      create: {
        email: demoUser.email,
        name: demoUser.name,
        emailVerified: true,
      },
    });
    userIds[demoUser.email] = user.id;

    await client.member.upsert({
      where: {
        organizationId_userId: {
          organizationId: organization.id,
          userId: user.id,
        },
      },
      update: { role: demoUser.role },
      create: {
        organizationId: organization.id,
        userId: user.id,
        role: demoUser.role,
      },
    });
  }

  const locationIds: Record<string, string> = {};
  for (const demoLocation of DEMO_LOCATIONS) {
    const location = await client.location.upsert({
      where: {
        organizationId_slug: {
          organizationId: organization.id,
          slug: demoLocation.slug,
        },
      },
      update: {
        name: demoLocation.name,
        phone: demoLocation.phone,
        address: demoLocation.address,
        postalCode: demoLocation.postalCode,
        timezone: demoLocation.timezone,
        taxZone: demoLocation.taxZone,
        isOpen: true,
        isPrimary: demoLocation.isPrimary,
        printerWidth: demoLocation.printerWidth,
        ticketHeader: demoLocation.ticketHeader,
        ticketFooter: demoLocation.ticketFooter,
      },
      create: {
        organizationId: organization.id,
        name: demoLocation.name,
        slug: demoLocation.slug,
        phone: demoLocation.phone,
        address: demoLocation.address,
        postalCode: demoLocation.postalCode,
        timezone: demoLocation.timezone,
        taxZone: demoLocation.taxZone,
        isOpen: true,
        isPrimary: demoLocation.isPrimary,
        printerWidth: demoLocation.printerWidth,
        ticketHeader: demoLocation.ticketHeader,
        ticketFooter: demoLocation.ticketFooter,
      },
    });
    locationIds[demoLocation.slug] = location.id;
  }

  const employeeIds: Record<string, string> = {};
  for (const demoEmployee of DEMO_EMPLOYEES) {
    const locationId = locationIds[demoEmployee.locationSlug];
    if (!locationId) {
      throw new Error(`Missing seeded location "${demoEmployee.locationSlug}"`);
    }
    const linkedUserId = demoEmployee.userEmail
      ? userIds[demoEmployee.userEmail]
      : undefined;

    const employee = await client.employee.upsert({
      where: {
        organizationId_badgeCode: {
          organizationId: organization.id,
          badgeCode: demoEmployee.badgeCode,
        },
      },
      update: {
        locationId,
        userId: linkedUserId ?? null,
        fullName: demoEmployee.fullName,
        email: demoEmployee.email,
        phone: demoEmployee.phone,
        posRole: demoEmployee.posRole,
        hourlyRateCents: demoEmployee.hourlyRateCents,
        isActive: true,
      },
      create: {
        organizationId: organization.id,
        locationId,
        userId: linkedUserId ?? null,
        fullName: demoEmployee.fullName,
        email: demoEmployee.email,
        phone: demoEmployee.phone,
        badgeCode: demoEmployee.badgeCode,
        posRole: demoEmployee.posRole,
        hourlyRateCents: demoEmployee.hourlyRateCents,
        isActive: true,
      },
    });
    employeeIds[demoEmployee.badgeCode] = employee.id;
  }

  const existingSeedAudit = await client.auditLog.findFirst({
    where: {
      organizationId: organization.id,
      action: "seed.initialized",
      entityType: "Organization",
      entityId: organization.id,
    },
    select: { id: true },
  });

  if (!existingSeedAudit) {
    await client.auditLog.create({
      data: {
        organizationId: organization.id,
        locationId: locationIds["roma-norte"] ?? null,
        actorUserId: userIds["sofia@casamarea.mx"] ?? null,
        action: "seed.initialized",
        entityType: "Organization",
        entityId: organization.id,
        metadata: {
          locations: Object.keys(locationIds),
          employeeCount: Object.keys(employeeIds).length,
        },
      },
    });
  }

  return {
    organizationId: organization.id,
    locationIds,
    userIds,
    employeeIds,
  };
}

const isDirectExecution =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv[1] !== undefined &&
  (process.argv[1].endsWith("/src/seed.ts") ||
    process.argv[1].endsWith("\\src\\seed.ts"));

if (isDirectExecution) {
  seedDemoData()
    .then((result) => {
      console.info(
        `Seeded Casa Marea Demo (${result.organizationId}) with ${Object.keys(result.locationIds).length} locations and ${Object.keys(result.employeeIds).length} employees.`,
      );
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
