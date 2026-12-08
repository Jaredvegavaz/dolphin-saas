export const DEFAULT_TIMEZONE = "America/Mexico_City";

function parseIntStrict(value: string | undefined, label: string): number {
  if (value === undefined) {
    throw new Error(`Missing date part: ${label}`);
  }
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed)) {
    throw new Error(`Invalid integer for ${label}: ${value}`);
  }
  return parsed;
}

/**
 * Returns the offset in milliseconds between UTC and `timeZone` at `date`.
 * `offsetMs = localWallClockAsUtcTimestamp - utcTimestamp`.
 */
export function getTimezoneOffsetMs(
  date: Date,
  timeZone: string = DEFAULT_TIMEZONE
): number {
  const dateWithoutMs = new Date(Math.floor(date.getTime() / 1000) * 1000);
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hour12: false,
  });

  const map: Record<string, string> = {};
  for (const part of formatter.formatToParts(dateWithoutMs)) {
    map[part.type] = part.value;
  }

  const rawHour = parseIntStrict(map.hour, "hour");
  const hour = rawHour === 24 ? 0 : rawHour;
  const wallClockAsUtc = Date.UTC(
    parseIntStrict(map.year, "year"),
    parseIntStrict(map.month, "month") - 1,
    parseIntStrict(map.day, "day"),
    hour,
    parseIntStrict(map.minute, "minute"),
    parseIntStrict(map.second, "second")
  );

  return wallClockAsUtc - dateWithoutMs.getTime();
}

function zonedTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  ms: number,
  timeZone: string
): Date {
  const targetWallClockAsUtc = Date.UTC(year, month - 1, day, hour, minute, second, ms);

  const approxDate = new Date(targetWallClockAsUtc);
  const offset1 = getTimezoneOffsetMs(approxDate, timeZone);
  const date1 = new Date(targetWallClockAsUtc - offset1);

  const offset2 = getTimezoneOffsetMs(date1, timeZone);
  return new Date(targetWallClockAsUtc - offset2);
}

/**
 * Given "YYYY-MM-DD" and an IANA timezone, returns UTC `[start, end]` covering
 * `[00:00:00.000, 23:59:59.999]` in local business time.
 */
export function getZonedDateRange(
  dateStr: string,
  timeZone: string = DEFAULT_TIMEZONE
): { start: Date; end: Date } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) {
    throw new Error(`Formato de fecha inválido: "${dateStr}". Se esperaba "YYYY-MM-DD".`);
  }

  const year = parseIntStrict(match[1], "year");
  const month = parseIntStrict(match[2], "month");
  const day = parseIntStrict(match[3], "day");

  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    throw new Error(`Fecha calendario inválida: "${dateStr}".`);
  }

  const start = zonedTimeToUtc(year, month, day, 0, 0, 0, 0, timeZone);
  const end = zonedTimeToUtc(year, month, day, 23, 59, 59, 999, timeZone);
  return { start, end };
}

/**
 * Returns today's date as "YYYY-MM-DD" in the given timezone.
 */
export function getTodayDateString(
  timeZone: string = DEFAULT_TIMEZONE,
  now: Date = new Date()
): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/**
 * Formats a Date or ISO string into localized `es-MX` text in `timeZone`.
 */
export function formatDateInTimezone(
  date: Date | string,
  timeZone: string = DEFAULT_TIMEZONE,
  options?: Intl.DateTimeFormatOptions
): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("es-MX", {
    timeZone,
    ...options,
  }).format(d);
}

/**
 * Returns the UTC `[start, end]` bounds for calculating daily order folio numbers.
 * When an active shift opened before local midnight (overnight service), uses
 * `activeShiftOpenedAt` as `start` so folio numbering does not reset mid-shift.
 */
export function getDailyOrderNumberDateRange(
  timeZone: string = DEFAULT_TIMEZONE,
  activeShiftOpenedAt?: Date | null,
  now: Date = new Date()
): { start: Date; end: Date } {
  const todayStr = getTodayDateString(timeZone, now);
  const { start: startOfDay, end: endOfDay } = getZonedDateRange(todayStr, timeZone);

  const start =
    activeShiftOpenedAt && activeShiftOpenedAt < startOfDay
      ? activeShiftOpenedAt
      : startOfDay;

  return { start, end: endOfDay };
}

/**
 * Computes the next consecutive daily folio number starting at 1.
 */
export function calculateNextOrderNumber(lastOrderNumberToday?: number | null): number {
  if (
    typeof lastOrderNumberToday !== "number" ||
    Number.isNaN(lastOrderNumberToday) ||
    lastOrderNumberToday < 0
  ) {
    return 1;
  }
  return Math.floor(lastOrderNumberToday) + 1;
}
