import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTenantDb } from "@dolphin/db";
import { canManageCatalogContext } from "@/actions/catalog-shared";
import { CheckoutSettings } from "@/components/settings/CheckoutSettings";
import { requireTenantContext } from "@/lib/session";

export const metadata: Metadata = { title: "Caja y formas de pago" };
export const dynamic = "force-dynamic";

export default async function CheckoutSettingsPage() {
  const ctx = await requireTenantContext();
  if (!canManageCatalogContext(ctx)) redirect("/app");
  const db = getTenantDb(ctx.tenantCtx);
  const locationId = ctx.location.id;

  const [register, methods] = await Promise.all([
    // The first one is the register Vender charges with.
    db.posTerminalConfig.findFirst({
      where: { locationId, isActive: true },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        tipPresetBps: true,
        maxClosingDiffCents: true,
        voidNeedsManager: true,
        maxSoloDiscountBps: true,
      },
    }),
    db.paymentMethodConfig.findMany({
      where: { locationId },
      orderBy: [{ isActive: "desc" }, { sequence: "asc" }],
      select: { id: true, name: true, bucket: true, satFormaPagoCode: true, isActive: true },
    }),
  ]);

  return <CheckoutSettings key={locationId} register={register} methods={methods} />;
}
