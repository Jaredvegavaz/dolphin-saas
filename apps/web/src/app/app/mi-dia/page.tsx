import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { formatDateInTimezone, getTodayDateString } from "@dolphin/domain";
import { canManageFinanceContext } from "@/actions/finance-shared";
import { OwnerDayClient } from "@/components/owner-day/OwnerDayClient";
import { loadOwnerDayReport } from "@/lib/owner-day-query";
import { enforceAppRoleGuard, requireTenantContext } from "@/lib/session";
import { isoDateSchema } from "@/schemas/hr";

export const metadata: Metadata = {
  title: "Mi día",
};

export const dynamic = "force-dynamic";

export default async function OwnerDayPage({
  searchParams,
}: {
  searchParams: Promise<{ fecha?: string | string[]; sucursal?: string | string[] }>;
}) {
  const ctx = await requireTenantContext();
  enforceAppRoleGuard(ctx.memberRole, "/app/mi-dia");
  if (!canManageFinanceContext(ctx)) redirect("/app");

  const { fecha, sucursal } = await searchParams;
  const { timezone } = ctx.location;
  const today = getTodayDateString(timezone);
  const requested = isoDateSchema.safeParse(fecha);
  const isPastDay =
    requested.success && !Number.isNaN(Date.parse(requested.data)) && requested.data <= today;
  const day = isPastDay ? requested.data : today;
  const branches = ctx.locations.map(({ id, name }) => ({ id, name }));
  const selectedBranchId = branches.find((branch) => branch.id === sucursal)?.id ?? null;

  return (
    <OwnerDayClient
      report={await loadOwnerDayReport(ctx, { day, selectedBranchId })}
      day={day}
      today={today}
      branches={branches}
      selectedBranchId={selectedBranchId}
      updatedAt={formatDateInTimezone(new Date(), timezone, { timeStyle: "short" })}
    />
  );
}
