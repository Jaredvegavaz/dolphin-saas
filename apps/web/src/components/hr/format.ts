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

/** Work days are stored as a date at midnight UTC. */
export function formatWorkDay(iso: string): string {
  return formatDate(iso, { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
}

export function describeDays(days: readonly number[]): string {
  if (days.length === DAY_OF_WEEK_ITEMS.length) return "todos los días";
  return DAY_OF_WEEK_ITEMS.filter((day) => days.includes(day.value))
    .map((day) => day.shortLabel.toLowerCase())
    .join(", ");
}
