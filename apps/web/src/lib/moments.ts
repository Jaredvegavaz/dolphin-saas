import { formatDateInTimezone } from "@dolphin/domain";

/** When something happened, on the clock of the branch: "26 dic, 11:14 p.m.". */
export function formatMoment(iso: string | null, timezone: string): string {
  if (!iso) return "";
  return formatDateInTimezone(iso, timezone, {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}
