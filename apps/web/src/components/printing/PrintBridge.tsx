"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { TriangleAlert } from "lucide-react";
import { cn } from "@dolphin/ui";
import {
  countLateTickets,
  setPrintStatus,
  usePrintStatus,
  type PrintStatus,
} from "./print-status";
import { usePrintBridge } from "./usePrintBridge";

const STATUS_CHECK_MS = 60_000;

/**
 * Keeps this device printing on every screen and warns when tickets are stuck: with paper-only
 * kitchens, a ticket nobody printed is a dish nobody cooks.
 */
export function PrintBridge({
  canOpenPrinters = true,
  className,
}: {
  canOpenPrinters?: boolean;
  className?: string;
}) {
  usePrintBridge();
  const pathname = usePathname();
  const status = usePrintStatus();

  useEffect(() => {
    let stopped = false;
    async function check() {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      try {
        const response = await fetch("/api/print/status", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as PrintStatus;
        if (!stopped) setPrintStatus(data);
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

  if (!status || status.late.length === 0 || pathname === "/app/impresoras") return null;
  const total = countLateTickets(status);
  const [onlyPrinter] = status.late;
  const where = status.late.length === 1 && onlyPrinter ? ` en ${onlyPrinter.printerName}` : "";

  return (
    <div
      role="alert"
      className={cn(
        "flex min-h-11 items-center gap-x-3 bg-[var(--status-warning-soft)] px-4 text-sm font-medium text-[var(--status-warning)] print:hidden",
        className,
      )}
    >
      <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 py-2">
        {total === 1 ? "1 ticket sin imprimir" : `${total} tickets sin imprimir`}
        {where}
        {canOpenPrinters ? null : ". Avisa en caja"}
      </span>
      {canOpenPrinters ? (
        <Link
          href="/app/impresoras"
          className="spatial-focus-ring inline-flex min-h-11 shrink-0 items-center rounded-[var(--radius-control)] px-2 font-semibold underline underline-offset-4"
        >
          Revisar<span className="sr-only"> las impresoras</span>
        </Link>
      ) : null}
    </div>
  );
}
