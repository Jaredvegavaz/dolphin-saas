import type { WaiterTableDto } from "@/components/meseros/types";

export type TableTone = "ready" | "warning" | "muted" | "normal";

export interface TableState {
  label: string;
  tone: TableTone;
}

/** What the waiter has to know about a table, most urgent first. */
export function describeTableState(table: WaiterTableDto): TableState {
  if (table.status === "FREE") return { label: "Libre", tone: "muted" };
  if (table.hasReadyItems) return { label: "Lista para recoger", tone: "ready" };
  if (table.status === "BILL_REQUESTED") return { label: "Pidió la cuenta", tone: "warning" };
  if (table.unsentDeltaCount > 0) return { label: "Falta enviar a cocina", tone: "warning" };
  if (table.activeTotalCents === 0) return { label: "Sin pedir", tone: "normal" };
  if (table.kdsStatus === "DELIVERED") return { label: "Comiendo", tone: "normal" };
  return { label: "En cocina", tone: "normal" };
}

/** "Mesa 4" is just "4" in the list; names such as "Barra" stay whole. */
export function shortTableName(name: string): string {
  return /^mesa\s+(\S.*)$/i.exec(name.trim())?.[1] ?? name;
}

const MINUTE_MS = 60_000;

/** "12 min", "1 h 10"; empty when there is no start. */
export function describeElapsed(startedAtIso: string | null, nowMs: number): string {
  const startedMs = startedAtIso ? Date.parse(startedAtIso) : Number.NaN;
  if (Number.isNaN(startedMs)) return "";
  const minutes = Math.max(0, Math.floor((nowMs - startedMs) / MINUTE_MS));
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest === 0 ? `${Math.floor(minutes / 60)} h` : `${Math.floor(minutes / 60)} h ${rest}`;
}
