import type { TenantTxClient } from "@dolphin/db";
import { getShiftSearchWindow, pickCurrentShift } from "./current-shift";

/** An entry older than this is somebody who forgot to clock out. */
const FORGOTTEN_CLOCK_OUT_MS = 16 * 60 * 60 * 1000;

interface DutyShift {
  startsAt: Date;
  endsAt: Date;
  kitchenStationId: string | null;
}

/**
 * Who can receive dishes in one kitchen. If somebody there clocked in, only whoever clocked in;
 * in restaurants that do not use the clock, whoever is within the hours of their shift.
 */
export function selectCooksOnDuty(
  employees: readonly { id: string; hasClockedIn: boolean; shifts: readonly DutyShift[] }[],
  stationId: string,
  now: Date,
): string[] {
  const inKitchen = employees.flatMap((employee) => {
    const shift = pickCurrentShift(employee.shifts, now);
    return shift?.kitchenStationId === stationId ? [{ ...employee, shift }] : [];
  });
  const clockedIn = inKitchen.filter((employee) => employee.hasClockedIn);
  const onDuty =
    clockedIn.length > 0
      ? clockedIn
      : inKitchen.filter(({ shift }) => shift.startsAt <= now && now <= shift.endsAt);
  return onDuty.map((employee) => employee.id);
}

export async function loadCooksOnDuty(
  tx: TenantTxClient,
  locationId: string,
  stationId: string,
  now = new Date(),
): Promise<string[]> {
  const { startsBefore, endsAfter } = getShiftSearchWindow(now);
  const currentShift = {
    locationId,
    status: { in: ["SCHEDULED" as const, "CONFIRMED" as const] },
    startsAt: { lte: startsBefore },
    endsAt: { gte: endsAfter },
  };
  const employees = await tx.employee.findMany({
    where: {
      isActive: true,
      shiftAssignments: { some: { ...currentShift, kitchenStationId: stationId } },
    },
    select: {
      id: true,
      shiftAssignments: {
        where: currentShift,
        select: { startsAt: true, endsAt: true, kitchenStationId: true },
      },
      attendanceRecords: {
        where: {
          locationId,
          checkOutAt: null,
          checkInAt: { gte: new Date(now.getTime() - FORGOTTEN_CLOCK_OUT_MS) },
        },
        take: 1,
        select: { id: true },
      },
    },
  });
  return selectCooksOnDuty(
    employees.map((employee) => ({
      id: employee.id,
      hasClockedIn: employee.attendanceRecords.length > 0,
      shifts: employee.shiftAssignments,
    })),
    stationId,
    now,
  );
}
