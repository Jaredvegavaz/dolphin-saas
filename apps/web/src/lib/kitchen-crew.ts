import type { getTenantDb } from "@dolphin/db";
import { getShiftSearchWindow, pickCurrentShift } from "./current-shift";

export interface KitchenCrewMember {
  employeeId: string;
  name: string;
  /** Kitchen the manager gave this person for the current shift. */
  stationId: string | null;
}

/** Who can be tapped as the cook of a dish: kitchen staff plus whoever has a kitchen today. */
export async function loadKitchenCrew(
  db: ReturnType<typeof getTenantDb>,
  locationId: string,
  now = new Date(),
): Promise<KitchenCrewMember[]> {
  const { startsBefore, endsAfter } = getShiftSearchWindow(now);
  const currentShift = {
    locationId,
    status: { in: ["SCHEDULED" as const, "CONFIRMED" as const] },
    startsAt: { lte: startsBefore },
    endsAt: { gte: endsAfter },
  };
  const employees = await db.employee.findMany({
    where: {
      locationId,
      isActive: true,
      OR: [
        { posRole: "KITCHEN" },
        { shiftAssignments: { some: { ...currentShift, kitchenStationId: { not: null } } } },
      ],
    },
    orderBy: { fullName: "asc" },
    select: {
      id: true,
      fullName: true,
      shiftAssignments: {
        where: currentShift,
        select: { startsAt: true, endsAt: true, kitchenStationId: true },
      },
    },
  });
  return employees.map((employee) => ({
    employeeId: employee.id,
    name: employee.fullName,
    stationId: pickCurrentShift(employee.shiftAssignments, now)?.kitchenStationId ?? null,
  }));
}
