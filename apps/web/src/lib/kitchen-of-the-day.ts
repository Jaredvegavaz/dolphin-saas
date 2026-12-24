import { cookies } from "next/headers";
import type { EmployeePosRole, getTenantDb } from "@dolphin/db";
import { ASK_STATION, STATION_COOKIE } from "@/components/cocina/kds-station-view";
import { getShiftSearchWindow, pickCurrentShift } from "./current-shift";

export interface KitchenOfTheDay {
  /** Kitchen the manager gave this person for the current shift. */
  stationId: string | null;
  /** A cook without one picks it on the kitchen screen. */
  mustChoose: boolean;
}

/** After a PIN, points this device's kitchen screen at the kitchen that person has today. */
export async function openKitchenOfTheDay(
  db: ReturnType<typeof getTenantDb>,
  person: { employeeId: string; posRole: EmployeePosRole; locationId: string },
): Promise<KitchenOfTheDay> {
  if (person.posRole !== "KITCHEN" && person.posRole !== "MANAGER") {
    return { stationId: null, mustChoose: false };
  }
  const now = new Date();
  const { startsBefore, endsAfter } = getShiftSearchWindow(now);
  const [shifts, activeStations] = await Promise.all([
    db.shiftAssignment.findMany({
      where: {
        employeeId: person.employeeId,
        locationId: person.locationId,
        status: { in: ["SCHEDULED", "CONFIRMED"] },
        startsAt: { lte: startsBefore },
        endsAt: { gte: endsAfter },
      },
      select: { startsAt: true, endsAt: true, kitchenStationId: true },
    }),
    db.kitchenStation.findMany({
      where: { locationId: person.locationId, isActive: true },
      select: { id: true },
    }),
  ]);
  const assignedId = pickCurrentShift(shifts, now)?.kitchenStationId;
  const stationId = activeStations.some(({ id }) => id === assignedId) ? assignedId! : null;
  const mustChoose =
    stationId === null && person.posRole === "KITCHEN" && activeStations.length > 1;

  if (stationId || mustChoose) {
    const cookieStore = await cookies();
    // The screen itself also writes it when another kitchen is picked.
    cookieStore.set(STATION_COOKIE, stationId ?? ASK_STATION, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
    });
  }
  return { stationId, mustChoose };
}
