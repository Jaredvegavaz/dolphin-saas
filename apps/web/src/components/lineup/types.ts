import type { EmployeePosRole } from "@dolphin/db";

export interface LineupShift {
  id: string;
  scheduleId: string | null;
  startTimeHHMM: string;
  endTimeHHMM: string;
  kitchenStationId: string | null;
}

export interface LineupPerson {
  id: string;
  fullName: string;
  posRole: EmployeePosRole;
  shifts: LineupShift[];
}

export interface LineupSchedule {
  id: string;
  name: string;
  startTimeHHMM: string;
  endTimeHHMM: string;
}

export interface LineupKitchen {
  id: string;
  name: string;
}

export interface LineupData {
  date: string;
  today: string;
  tomorrow: string;
  people: LineupPerson[];
  schedules: LineupSchedule[];
  /** Empty when the branch has a single kitchen: there is nothing to choose. */
  kitchens: LineupKitchen[];
}

/** Roles that can open a kitchen screen. */
export function worksInKitchen(posRole: EmployeePosRole): boolean {
  return posRole === "KITCHEN" || posRole === "MANAGER";
}
