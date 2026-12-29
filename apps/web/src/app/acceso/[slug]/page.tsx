import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DEMO_ORGANIZATION_SLUG, prisma } from "@dolphin/db";
import { DolphinLogo, SpatialCanvas } from "@dolphin/ui";
import { appIdentity, appViewport, DOLPHIN_APPS, isDeviceUse, type DeviceUse } from "@/lib/apps";
import { StaffPinLoginForm } from "@/components/auth/StaffPinLoginForm";
import { ensureDemoStaffPins, isDemoAccessEnabled } from "@/lib/demo-auth";

export const dynamic = "force-dynamic";

interface StaffAccessProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ puesto?: string | string[] }>;
}

/** The link sent to the team is for their phones; shared equipment says which screen it is. */
function resolveApp(puesto: string | string[] | undefined): DeviceUse {
  return isDeviceUse(puesto) ? puesto : "meseros";
}

export async function generateMetadata({
  params,
  searchParams,
}: StaffAccessProps): Promise<Metadata> {
  const [{ slug }, { puesto }] = await Promise.all([params, searchParams]);
  const normalizedSlug = slug.trim().toLowerCase();
  const org = await prisma.organization.findUnique({
    where: { slug: normalizedSlug },
    select: { name: true, onboardingCompleted: true },
  });
  return {
    ...appIdentity(resolveApp(puesto)),
    title:
      org && org.onboardingCompleted
        ? `Acceso personal · ${org.name}`
        : "Acceso de personal",
  };
}

export async function generateViewport({
  searchParams,
}: Pick<StaffAccessProps, "searchParams">): Promise<Viewport> {
  return appViewport(resolveApp((await searchParams).puesto));
}

export default async function DirectStaffAccessPage({
  params,
  searchParams,
}: StaffAccessProps) {
  const [{ slug }, { puesto }] = await Promise.all([params, searchParams]);
  const app = resolveApp(puesto);
  const normalizedSlug = slug.trim().toLowerCase();

  const organization = await prisma.organization.findUnique({
    where: { slug: normalizedSlug },
    select: {
      id: true,
      name: true,
      slug: true,
      onboardingCompleted: true,
    },
  });

  if (!organization || !organization.onboardingCompleted) {
    notFound();
  }

  if (
    organization.slug === DEMO_ORGANIZATION_SLUG &&
    isDemoAccessEnabled()
  ) {
    await ensureDemoStaffPins(organization.id);
  }

  return (
    <SpatialCanvas
      as="main"
      className="flex min-h-screen items-center justify-center px-6 py-10"
    >
      <div className="flex w-full max-w-sm flex-col items-center gap-6">
        <div className="flex flex-col items-center gap-4 text-center">
          <DolphinLogo app={app} variant="markOnly" size="xl" label={`Dolphin ${DOLPHIN_APPS[app].name}`} />
          <div className="flex flex-col gap-1">
            <p className="text-base text-[var(--ink-muted)]">{organization.name}</p>
            <h1 className="text-3xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
              Escribe tu PIN
            </h1>
          </div>
        </div>

        <StaffPinLoginForm
          fixedSlug={organization.slug}
          restaurantName={organization.name}
        />

        <Link
          href="/login"
          className="spatial-focus-ring inline-flex min-h-11 items-center rounded-[var(--radius-control)] px-2 text-base font-medium text-[var(--accent-primary)] hover:underline"
        >
          No soy de {organization.name}
        </Link>
      </div>
    </SpatialCanvas>
  );
}
