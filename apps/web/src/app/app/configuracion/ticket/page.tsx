import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { canManageCatalogContext } from "@/actions/catalog-shared";
import { TicketSettingsForm } from "@/components/settings/TicketSettingsForm";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = { title: "Ticket del cliente" };
export const dynamic = "force-dynamic";

export default async function TicketSettingsPage() {
  const ctx = await requireTenantContext();
  if (!canManageCatalogContext(ctx)) redirect("/app");

  return (
    <TicketSettingsForm
      key={ctx.location.id}
      businessName={ctx.organization.name}
      rfc={ctx.organization.rfc}
      location={ctx.location}
    />
  );
}
