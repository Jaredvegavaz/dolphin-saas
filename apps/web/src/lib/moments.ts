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

const MINUTE_MS = 60_000;
const DAY_MINUTES = 24 * 60;

/**
 * The first moment after `startIso` when the clock of the branch reads `clock` ("23:30").
 * Counts from the start on that same clock, so the device's own time zone never matters.
 */
export function nextTimeOnClock(startIso: string, clock: string, timezone: string): Date | null {
  const wanted = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(clock);
  if (!wanted) return null;
  const start = new Date(Math.floor(Date.parse(startIso) / MINUTE_MS) * MINUTE_MS);
  const [hours, minutes] = formatDateInTimezone(start, timezone, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .split(":")
    .map(Number);
  const target = Number(wanted[1]) * 60 + Number(wanted[2]);
  const elapsed = target - ((hours ?? 0) * 60 + (minutes ?? 0));
  return new Date(start.getTime() + (elapsed > 0 ? elapsed : elapsed + DAY_MINUTES) * MINUTE_MS);
}
