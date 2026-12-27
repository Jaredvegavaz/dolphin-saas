import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTenantDb, hasMemberPermission } from "@dolphin/db";
import { formatDateInTimezone, getTodayDateString } from "@dolphin/domain";
import { canManageCatalogContext } from "@/actions/catalog-shared";
import { LineupClient } from "@/components/lineup/LineupClient";
import { StaffSectionTabs } from "@/components/team/StaffSectionTabs";
import { enforceAppRoleGuard, requireTenantContext } from "@/lib/session";
import { isoDateSchema } from "@/schemas/hr";

export const metadata: Metadata = {
  title: "Quién atiende hoy",
};

export const dynamic = "force-dynamic";

function nextDay(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

export default async function LineupPage({
  searchParams,
}: {
  searchParams: Promise<{ fecha?: string | string[] }>;
}) {
  const ctx = await requireTenantContext();
  enforceAppRoleGuard(ctx.memberRole, "/app/alineacion");
  if (!canManageCatalogContext(ctx)) redirect("/app");

  const { id: locationId, timezone } = ctx.location;
  const today = getTodayDateString(timezone);
  const requested = isoDateSchema.safeParse((await searchParams).fecha);
  const isRealDate = requested.success && !Number.isNaN(Date.parse(requested.data));
  const date = isRealDate ? requested.data : today;
  const shiftDate = new Date(`${date}T00:00:00.000Z`);

  const db = getTenantDb(ctx.tenantCtx);
  const shiftsOfTheDay = {
    locationId,
    shiftDate,
    status: { notIn: ["CANCELLED" as const, "NO_SHOW" as const] },
  };
  const [employees, schedules, kitchens] = await Promise.all([
    db.employee.findMany({
      where: {
        isActive: true,
        OR: [{ locationId }, { shiftAssignments: { some: shiftsOfTheDay } }],
      },
      orderBy: { fullName: "asc" },
      select: {
        id: true,
        fullName: true,
        posRole: true,
        shiftAssignments: { where: shiftsOfTheDay, orderBy: { startsAt: "asc" } },
      },
    }),
    db.shiftSchedule.findMany({
      where: { locationId, isActive: true },
      orderBy: { startTimeHHMM: "asc" },
      select: { id: true, name: true, startTimeHHMM: true, endTimeHHMM: true },
    }),
    db.kitchenStation.findMany({
      where: { locationId, isActive: true },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const toHHMM = (value: Date) =>
    formatDateInTimezone(value, timezone, { hour: "2-digit", minute: "2-digit", hour12: false });

  return (
    <LineupClient
      sectionTabs={
        <StaffSectionTabs
          active="lineup"
          hiddenFeatures={ctx.organization.hiddenFeatures}
          canManageTeam={hasMemberPermission(ctx.memberRole, "canManageTeam")}
        />
      }
      data={{
        date,
        today,
        tomorrow: nextDay(today),
        schedules,
        kitchens: kitchens.length > 1 ? kitchens : [],
        people: employees.map(({ shiftAssignments, ...person }) => ({
          ...person,
          shifts: shiftAssignments.map((shift) => ({
            id: shift.id,
            scheduleId: shift.scheduleId,
            startTimeHHMM: toHHMM(shift.startsAt),
            endTimeHHMM: toHHMM(shift.endsAt),
            kitchenStationId: shift.kitchenStationId,
          })),
        })),
      }}
    />
  );
}
