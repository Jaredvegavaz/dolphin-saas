import { useSyncExternalStore } from "react";

export interface LatePrinter {
  printerName: string;
  count: number;
}

export interface PrintStatus {
  /** Printers in use at the branch. */
  printersCount: number;
  /** The ones with tickets that should already be on paper. */
  late: readonly LatePrinter[];
}

let current: PrintStatus | null = null;
const listeners = new Set<() => void>();

/** Shared by the warning and the label of the top bar, so the server is asked only once. */
export function setPrintStatus(next: PrintStatus): void {
  current = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Null until the first answer arrives. */
export function usePrintStatus(): PrintStatus | null {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
}

export function countLateTickets(status: PrintStatus): number {
  return status.late.reduce((sum, printer) => sum + printer.count, 0);
}
