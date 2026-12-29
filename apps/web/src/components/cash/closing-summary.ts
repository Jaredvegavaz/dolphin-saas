import type { ExpectedCashSummary } from "@dolphin/domain";

/** What the card terminal should have charged: its own report includes the tips. */
export function expectedTerminalCents(summary: ExpectedCashSummary): number {
  return summary.byBucket.CARD.salesCents + summary.byBucket.CARD.tipsCents;
}

/** Reads one amount of the summary stored with a closed shift; old shifts may not have it. */
export function readStoredCents(
  summary: unknown,
  key: "terminalReportCents" | "terminalExpectedCents",
): number | null {
  if (typeof summary !== "object" || summary === null) return null;
  const value: unknown = Reflect.get(summary, key);
  return typeof value === "number" ? value : null;
}
