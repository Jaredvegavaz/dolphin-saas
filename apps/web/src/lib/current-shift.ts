/** How far from a shift its PIN still belongs to it: early arrivals and late closings. */
const TOLERANCE_MS = 4 * 60 * 60 * 1000;

interface ShiftTimes {
  startsAt: Date;
  endsAt: Date;
}

/** The shift someone is working now, or the closest one; when two overlap, the one that began last. */
export function pickCurrentShift<T extends ShiftTimes>(
  shifts: readonly T[],
  now: Date,
): T | null {
  const distance = ({ startsAt, endsAt }: ShiftTimes) =>
    Math.max(startsAt.getTime() - now.getTime(), now.getTime() - endsAt.getTime(), 0);
  const [closest] = shifts
    .filter((shift) => distance(shift) <= TOLERANCE_MS)
    .sort((a, b) => distance(a) - distance(b) || b.startsAt.getTime() - a.startsAt.getTime());
  return closest ?? null;
}

export function getShiftSearchWindow(now: Date): { startsBefore: Date; endsAfter: Date } {
  return {
    startsBefore: new Date(now.getTime() + TOLERANCE_MS),
    endsAfter: new Date(now.getTime() - TOLERANCE_MS),
  };
}
