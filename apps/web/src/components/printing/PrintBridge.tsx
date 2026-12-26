"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { TriangleAlert } from "lucide-react";
import { usePrintBridge } from "./usePrintBridge";

const STATUS_CHECK_MS = 60_000;

interface LatePrinter {
  printerName: string;
  count: number;
}

/**
 * Keeps this device printing on every screen and warns when tickets are stuck: with paper-only
 * kitchens, a ticket nobody printed is a dish nobody cooks.
 */
export function PrintBridge({ canOpenPrinters = true }: { canOpenPrinters?: boolean }) {
  usePrintBridge();
  const pathname = usePathname();
  const [late, setLate] = useState<LatePrinter[]>([]);

  useEffect(() => {
    let stopped = false;
    async function check() {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      try {
        const response = await fetch("/api/print/status", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as { late?: LatePrinter[] };
        if (!stopped) setLate(data.late ?? []);
      } catch {
        // The next check tries again.
      }
    }
    void check();
    const timer = setInterval(() => void check(), STATUS_CHECK_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, []);

  if (late.length === 0 || pathname === "/app/impresoras") return null;
  const total = late.reduce((sum, printer) => sum + printer.count, 0);
  const names = late.map((printer) => printer.printerName).join(", ");

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[var(--radius-card)] border border-[var(--status-warning)] print:hidden bg-[var(--status-warning-soft)] px-4 py-2 text-sm text-[var(--ink-primary)]"
    >
      <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 basis-56">
        {total === 1 ? "1 ticket no ha salido" : `${total} tickets no han salido`} en {names}.
        Revisa que la impresora y su equipo estén encendidos.
      </span>
      {canOpenPrinters ? (
        <Link
          href="/app/impresoras"
          className="spatial-focus-ring inline-flex min-h-11 items-center rounded-[var(--radius-control)] px-2 font-semibold text-[var(--accent-secondary)]"
        >
          Ver impresoras
        </Link>
      ) : null}
    </div>
  );
}
