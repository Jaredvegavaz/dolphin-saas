import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@dolphin/db";
import { SpatialCanvas } from "@dolphin/ui";
import { FoundersAdminClient } from "@/components/founders/FoundersAdminClient";
import { requirePlatformAdmin } from "@/lib/platform-admin";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Solicitudes de Socios Fundadores",
  robots: { index: false },
};

export default async function FoundersAdminPage() {
  await requirePlatformAdmin();
  const applications = await prisma.founderApplication.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  const accounts = await prisma.user.findMany({
    where: { email: { in: applications.map((application) => application.email) } },
    select: { email: true },
  });
  const registered = new Set(accounts.map((account) => account.email));

  return (
    <SpatialCanvas as="main" className="min-h-screen px-4 py-6 sm:px-8">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
        <Link
          href="/app"
          className="spatial-focus-ring inline-flex min-h-11 w-fit items-center gap-2 rounded-[var(--radius-control)] px-2 text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          Volver a Dolphin
        </Link>
        <FoundersAdminClient
          applications={applications.map((application) => ({
            id: application.id,
            restaurantName: application.restaurantName,
            contactName: application.contactName,
            phone: application.phone,
            email: application.email,
            city: application.city,
            branchCount: application.branchCount,
            currentSystem: application.currentSystem,
            notes: application.notes,
            status: registered.has(application.email) ? "REGISTERED" : application.status,
            createdAtLabel: new Intl.DateTimeFormat("es-MX", {
              dateStyle: "medium",
              timeStyle: "short",
              timeZone: "America/Mexico_City",
            }).format(application.createdAt),
          }))}
        />
      </div>
    </SpatialCanvas>
  );
}
