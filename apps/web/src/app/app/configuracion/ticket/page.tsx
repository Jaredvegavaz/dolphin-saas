import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTenantDb } from "@dolphin/db";
import { canManageCatalogContext } from "@/actions/catalog-shared";
import { TicketSettingsForm } from "@/components/settings/TicketSettingsForm";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = { title: "Ticket del cliente" };
export const dynamic = "force-dynamic";

export default async function TicketSettingsPage() {
  const ctx = await requireTenantContext();
  if (!canManageCatalogContext(ctx)) redirect("/app");

  const receiptPrinters = await getTenantDb(ctx.tenantCtx).kitchenPrinter.findMany({
    where: { locationId: ctx.location.id, useType: "RECEIPT", isActive: true },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true },
  });

  return (
    <TicketSettingsForm
      key={ctx.location.id}
      businessName={ctx.organization.name}
      rfc={ctx.organization.rfc}
      location={ctx.location}
      receiptPrinters={receiptPrinters}
    />
  );
}
