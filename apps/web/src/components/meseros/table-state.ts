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
