"use server";

import { revalidatePath } from "next/cache";
import { createId, EmployeePosRole, prisma } from "@dolphin/db";
import { setUpNewBranch } from "@/lib/branch-setup";
import { isPrismaUniqueError } from "./catalog-shared";
import { hashEmployeePin, setOperatorCookie } from "@/lib/operator-pin";
import { hiddenFeaturesForNewRestaurant } from "@/lib/restaurant-features";
import { getServerSession } from "@/lib/session";
import { computePinLookupHash } from "@/lib/staff-session";
import {
  onboardingSchema,
  slugifyRestaurant,
  type OnboardingInput,
} from "@/schemas/onboarding";

export type OnboardingActionResult =
  | { ok: true; redirectTo: string }
  | { ok: false; error: string };

/** The link of the online store; it can be changed later in its settings. */
async function findFreeSlug(restaurantName: string): Promise<string> {
  const base = slugifyRestaurant(restaurantName).slice(0, 55) || "restaurante";
  const taken = await prisma.organization.findMany({
    where: { slug: { startsWith: base } },
    select: { slug: true },
  });
  const slugs = new Set(taken.map((organization) => organization.slug));
  let candidate = base;
  for (let suffix = 2; slugs.has(candidate); suffix += 1) candidate = `${base}-${suffix}`;
  return candidate;
}

export async function completeOnboardingAction(
  rawInput: OnboardingInput,
): Promise<OnboardingActionResult> {
  const parsed = onboardingSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Revisa los datos ingresados",
    };
  }

  const session = await getServerSession();
  if (!session) {
    return {
      ok: false,
      error: "Tu sesión expiró. Inicia sesión de nuevo.",
    };
  }

  const {
    restaurantName,
    serviceStyles,
    locationName,
    postalCode,
    taxZone,
    address,
    managerPin,
  } = parsed.data;

  const timezone =
    taxZone === "BORDER_8" ? "America/Tijuana" : "America/Mexico_City";
  const locationSlug = slugifyRestaurant(locationName) || "matriz";
  const pinHash = await hashEmployeePin(managerPin);

  const createRestaurant = async () => {
    const slug = await findFreeSlug(restaurantName);
    return prisma.$transaction(async (tx) => {
      const organization = await tx.organization.create({
        data: {
          id: createId(),
          name: restaurantName,
          slug,
          currencyCode: "MXN",
          timezone,
          onboardingCompleted: true,
          hiddenFeatures: hiddenFeaturesForNewRestaurant(serviceStyles),
        },
        select: { id: true },
      });

      await tx.$executeRaw`SELECT set_config('app.current_organization_id', ${organization.id}, true)`;
      await tx.$executeRaw`SET LOCAL ROLE dolphin_app`;

      await tx.member.create({
        data: {
          id: createId(),
          organizationId: organization.id,
          userId: session.user.id,
          role: "owner",
        },
      });

      const location = await tx.location.create({
        data: {
          id: createId(),
          organizationId: organization.id,
          name: locationName,
          slug: locationSlug,
          postalCode,
          taxZone,
          address: address && address.length > 0 ? address : null,
          timezone,
          isPrimary: true,
          isOpen: true,
        },
        select: { id: true },
      });

      await tx.$executeRaw`SELECT set_config('app.current_location_id', ${location.id}, true)`;

      await setUpNewBranch(tx, {
        organizationId: organization.id,
        locationId: location.id,
        taxZone,
      });

      const pinLookupHash = computePinLookupHash(organization.id, managerPin);
      const employee = await tx.employee.create({
        data: {
          id: createId(),
          organizationId: organization.id,
          locationId: location.id,
          userId: session.user.id,
          fullName: session.user.name,
          email: session.user.email,
          pinHash,
          pinLookupHash,
          badgeCode: "MGR-01",
          posRole: EmployeePosRole.MANAGER,
          isActive: true,
        },
        select: { id: true },
      });

      await tx.auditLog.create({
        data: {
          id: createId(),
          organizationId: organization.id,
          locationId: location.id,
          actorUserId: session.user.id,
          actorEmployeeId: employee.id,
          action: "onboarding.completed",
          entityType: "Organization",
          entityId: organization.id,
          metadata: {
            slug,
            serviceStyles,
            taxZone,
            postalCode,
          },
        },
      });

      await tx.session.update({
        where: { id: session.session.id },
        data: {
          activeOrganizationId: organization.id,
          activeLocationId: location.id,
        },
      });

      return {
        organizationId: organization.id,
        locationId: location.id,
        employeeId: employee.id,
      };
    });
  };

  try {
    // Someone else may take the same link in the instant between looking and saving.
    const created = await createRestaurant().catch((error: unknown) => {
      if (!isPrismaUniqueError(error)) throw error;
      return createRestaurant();
    });

    await setOperatorCookie({
      employeeId: created.employeeId,
      organizationId: created.organizationId,
      locationId: created.locationId,
      posRole: EmployeePosRole.MANAGER,
    });

    revalidatePath("/app");
    return {
      ok: true,
      redirectTo: "/app",
    };
  } catch {
    return {
      ok: false,
      error: "No pudimos completar la configuración. Intenta nuevamente.",
    };
  }
}
