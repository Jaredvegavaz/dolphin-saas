const MINUTE_MS = 60_000;

/** How staff say a wait out loud: "12 min", "1 h 05", "3 días". */
export function describeMinutes(minutes: number): string {
  const whole = Math.max(0, Math.floor(minutes));
  if (whole < 60) return `${whole} min`;
  const hours = Math.floor(whole / 60);
  if (hours >= 24) return hours < 48 ? "1 día" : `${Math.floor(hours / 24)} días`;
  const rest = whole % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${String(rest).padStart(2, "0")}`;
}

/** Time since a moment; empty when there is no start. */
export function describeElapsed(startedAtIso: string | null, nowMs: number): string {
  const startedMs = startedAtIso ? Date.parse(startedAtIso) : Number.NaN;
  return Number.isNaN(startedMs) ? "" : describeMinutes((nowMs - startedMs) / MINUTE_MS);
}
