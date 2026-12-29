const MIN_HOURS_SHOWN = 6;
const LAST_HOUR = 23;
const SMALLEST_TOP_CENTS = 100_00;

/** Hours to draw: the ones with sales in either day, padded so that one sale is still a line. */
export function buildHourRange(
  today: readonly number[],
  lastWeek: readonly number[] | null,
  currentHour: number,
): number[] {
  const withSales = Array.from({ length: LAST_HOUR + 1 }, (_, hour) => hour).filter(
    (hour) => (today[hour] ?? 0) > 0 || (lastWeek?.[hour] ?? 0) > 0,
  );
  let first = Math.min(currentHour, ...withSales);
  let last = Math.max(currentHour, ...withSales);
  while (last - first + 1 < MIN_HOURS_SHOWN) {
    if (first > 0) first -= 1;
    else last += 1;
  }
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}

/** Round amount for the top of the axis: 1, 2 or 5 times a power of ten. */
export function niceCeiling(cents: number): number {
  if (cents <= SMALLEST_TOP_CENTS) return SMALLEST_TOP_CENTS;
  const power = 10 ** Math.floor(Math.log10(cents));
  const step = [1, 2, 4, 5, 10].find((factor) => cents <= factor * power) ?? 10;
  return step * power;
}
