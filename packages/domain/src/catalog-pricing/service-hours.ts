import { DEFAULT_TIMEZONE } from "../timezone/index";

/**
 * Current wall-clock time in `timeZone` as an hour float in [0, 24),
 * e.g. 13.5 means 13:30. Used to decide whether a category is on sale now.
 */
export function getLocalHourFloat(
  timeZone: string = DEFAULT_TIMEZONE,
  now: Date = new Date(),
): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const map: Record<string, string> = {};
  for (const part of parts) map[part.type] = part.value;

  // Some engines render midnight as "24" with hour12:false.
  let hour = Number.parseInt(map.hour ?? "0", 10);
  if (!Number.isFinite(hour) || hour === 24) hour = 0;
  const minute = Number.parseInt(map.minute ?? "0", 10);

  return hour + (Number.isFinite(minute) ? minute / 60 : 0);
}

/**
 * Whether a category sold within the daily window [from, until) is on sale at
 * `hour`. A full-day window (0 to 24) is always on sale.
 */
export function isWithinServiceHours(
  availableFromHour: number,
  availableUntilHour: number,
  hour: number,
): boolean {
  if (availableFromHour <= 0 && availableUntilHour >= 24) return true;
  return hour >= availableFromHour && hour < availableUntilHour;
}

/** Formats an hour float as "HH:MM", e.g. 7.5 to "07:30". */
export function formatServiceHour(hour: number): string {
  const whole = Math.floor(hour);
  const minutes = Math.round((hour - whole) * 60);
  const carry = minutes === 60 ? 1 : 0;
  const hh = String((whole + carry) % 24).padStart(2, "0");
  const mm = String(carry ? 0 : minutes).padStart(2, "0");
  return `${hh}:${mm}`;
}
