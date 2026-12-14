import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DEMO_ORGANIZATION_SLUG, prisma } from "@dolphin/db";
import { DolphinLogo, SpatialCanvas } from "@dolphin/ui";
import { StaffPinLoginForm } from "@/components/auth/StaffPinLoginForm";
import { ensureDemoStaffPins, isDemoAccessEnabled } from "@/lib/demo-auth";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const normalizedSlug = slug.trim().toLowerCase();
  const org = await prisma.organization.findUnique({
    where: { slug: normalizedSlug },
    select: { name: true, onboardingCompleted: true },
  });
  return {
    title:
      org && org.onboardingCompleted
        ? `Acceso personal · ${org.name}`
        : "Acceso de personal",
  };
}

export default async function DirectStaffAccessPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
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
      className="flex min-h-screen items-center justify-center px-4 py-10"
    >
      <div className="flex w-full max-w-sm flex-col items-center gap-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <Link
            href="/"
            aria-label="Ir al inicio de dolphin"
            className="spatial-focus-ring inline-flex min-h-11 items-center rounded-[var(--radius-control)] px-1"
          >
            <DolphinLogo size="md" />
          </Link>
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-medium tracking-[-0.02em] text-[var(--ink-primary)]">
              {organization.name}
            </h1>
            <p className="text-sm text-[var(--ink-secondary)]">
              Ingresa tu PIN de empleado para abrir tu estación
            </p>
          </div>
        </div>

        <StaffPinLoginForm
          fixedSlug={organization.slug}
          restaurantName={organization.name}
        />
      </div>
    </SpatialCanvas>
  );
}
