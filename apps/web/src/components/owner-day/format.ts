const pesos = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  maximumFractionDigits: 0,
});
const weekdayAndDate = new Intl.DateTimeFormat("es-MX", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

/** Whole pesos: nobody reads cents in a summary. */
export function formatPesos(cents: number): string {
  return pesos.format(Math.round(cents / 100));
}

/** "viernes 18 de diciembre" */
export function formatDay(isoDate: string): string {
  return weekdayAndDate.format(new Date(`${isoDate}T00:00:00.000Z`)).replace(",", "");
}

/** "2 p.m." */
export function formatHour(hour: number): string {
  return `${hour % 12 === 0 ? 12 : hour % 12} ${hour % 24 < 12 ? "a.m." : "p.m."}`;
}

/** "2 a 3 p.m.", or "11 a.m. a 12 p.m." when the half of the day changes. */
export function formatHourRange(hour: number): string {
  const next = (hour + 1) % 24;
  const sameHalf = hour < 12 === next < 12;
  const start = sameHalf ? String(hour % 12 === 0 ? 12 : hour % 12) : formatHour(hour);
  return `${start} a ${formatHour(next)}`;
}

export function describeChange(changePct: number | null): string {
  if (changePct === null) return "Sin ventas para comparar";
  if (changePct === 0) return "Igual";
  return `${Math.abs(changePct)}% ${changePct > 0 ? "más" : "menos"}`;
}

export const WEEKDAYS = [
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
  "domingo",
] as const;
