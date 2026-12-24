import { z } from "zod";
import { getTodayDateString, getZonedDateRange } from "@dolphin/domain";

export const SALES_REPORT_MAX_DAYS = 93;
const DAY_MS = 86_400_000;

function toUtcDay(value: string): number {
  return Date.parse(`${value}T00:00:00.000Z`);
}

const reportDateSchema = z.string().refine((value) => {
  try {
    getZonedDateRange(value, "UTC");
    return /^\d{4}-\d{2}-\d{2}$/.test(value);
  } catch {
    return false;
  }
}, "Elige una fecha válida");

export const salesReportSchema = z
  .object({ from: reportDateSchema, to: reportDateSchema })
  .refine((v) => v.from <= v.to, "La fecha inicial debe ser anterior a la final")
  .refine(
    (v) => (toUtcDay(v.to) - toUtcDay(v.from)) / DAY_MS < SALES_REPORT_MAX_DAYS,
    "Elige un periodo de hasta 3 meses",
  );

export type SalesReportInput = z.infer<typeof salesReportSchema>;

/** Calendar-month range in the branch's time zone; the current month ends today. */
export function getSalesReportMonth(
  month: "current" | "previous",
  timeZone: string,
  now: Date = new Date(),
): SalesReportInput {
  const today = getTodayDateString(timeZone, now);
  const firstOfMonth = `${today.slice(0, 7)}-01`;
  if (month === "current") return { from: firstOfMonth, to: today };
  const to = new Date(toUtcDay(firstOfMonth) - DAY_MS).toISOString().slice(0, 10);
  return { from: `${to.slice(0, 7)}-01`, to };
}
