import { notFound, redirect } from "next/navigation";
import { getTenantDb } from "@dolphin/db";
import { requireTenantContext } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Every account opens in the selling screen; this keeps older links to a table working. */
export default async function TableAccountPage({
  params,
}: {
  params: Promise<{ tableId: string }>;
}) {
  const { tableId } = await params;
  const ctx = await requireTenantContext();
  const table = await getTenantDb(ctx.tenantCtx).restaurantTable.findFirst({
    where: { id: tableId, locationId: ctx.location.id, isActive: true },
    select: { id: true, parentTableId: true },
  });
  if (!table) notFound();
  redirect(`/pos?tableId=${table.parentTableId ?? table.id}`);
}
