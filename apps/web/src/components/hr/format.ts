import { formatDateInTimezone } from "@dolphin/domain";
import { formatDate } from "@dolphin/i18n";
import { DAY_OF_WEEK_ITEMS } from "@/schemas/hr";

export function formatClock(iso: string, timezone: string): string {
  return formatDateInTimezone(iso, timezone, { hour: "numeric", minute: "2-digit" });
}

/** "14:30" said like the rest of the times on screen. */
export function formatHour(hhmm: string): string {
  return formatClock(`1970-01-01T${hhmm}:00.000Z`, "UTC");
}

/** An entry without exit from another day is not somebody working: they forgot to clock out. */
export function isMissingExit(
  record: { state: string; workDateIso: string },
  todayIso: string,
): boolean {
  return record.state === "OPEN" && record.workDateIso.slice(0, 10) < todayIso;
}

/** Work days are stored as a date at midnight UTC. */
export function formatWorkDay(iso: string): string {
  return formatDate(iso, { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
}

const SHORTEST_RUN = 3;

/** "lunes a sábado" for days in a row, "lun, mié, vie" for the rest. */
export function describeDays(days: readonly number[]): string {
  if (days.length === DAY_OF_WEEK_ITEMS.length) return "todos los días";
  const start = DAY_OF_WEEK_ITEMS.findIndex((day) => days.includes(day.value));
  const run = DAY_OF_WEEK_ITEMS.slice(start, start + days.length);
  const first = run[0];
  const last = run.at(-1);
  const inARow = days.length >= SHORTEST_RUN && run.every((day) => days.includes(day.value));
  if (start !== -1 && inARow && first && last) {
    return `${first.label.toLowerCase()} a ${last.label.toLowerCase()}`;
  }
  return DAY_OF_WEEK_ITEMS.filter((day) => days.includes(day.value))
    .map((day) => day.shortLabel.toLowerCase())
    .join(", ");
}
