"use client";

import { useState } from "react";
import { Printer, RefreshCw } from "lucide-react";
import { formatDateInTimezone } from "@dolphin/domain";
import type { PrintJobStatus } from "@dolphin/db";
import { Button, cn, EmptyState, PillBar } from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";
import { PRINT_JOB_TYPE_LABELS, type PrintJobItem } from "./types";

export interface PrintQueueProps {
  jobs: PrintJobItem[];
  timeZone: string;
  isPending: boolean;
  onRefresh: () => void;
  onPreview: (job: PrintJobItem) => void;
  onRetry: (jobId: string) => void;
}

const FIRST_ROWS = 8;

const JOB_STATUS: Record<PrintJobStatus, { label: string; className: string }> = {
  PENDING: {
    label: esMxMessages.printers.queue.statusPending,
    className: "text-[var(--status-warning)]",
  },
  CLAIMED: {
    label: esMxMessages.printers.queue.statusPrinting,
    className: "text-[var(--ink-secondary)]",
  },
  PRINTED: {
    label: esMxMessages.printers.queue.statusPrinted,
    className: "text-[var(--status-available)]",
  },
  FAILED: {
    label: esMxMessages.printers.queue.statusError,
    className: "text-[var(--status-danger)]",
  },
};

/** Latest tickets of the branch, to look at one again or print it once more. */
export function PrintQueue({
  jobs,
  timeZone,
  isPending,
  onRefresh,
  onPreview,
  onRetry,
}: PrintQueueProps) {
  const [filter, setFilter] = useState<string>("all");
  const [showAll, setShowAll] = useState(false);
  const filtered = filter === "all" ? jobs : jobs.filter((job) => job.status === filter);
  const visible = showAll ? filtered : filtered.slice(0, FIRST_ROWS);

  return (
    <section aria-labelledby="print-queue-title" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="print-queue-title" className="text-lg font-semibold text-[var(--ink-primary)]">
          Tickets
        </h2>
        <Button type="button" variant="ghost" size="sm" onClick={onRefresh}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          {esMxMessages.common.refresh}
        </Button>
      </div>

      {jobs.length === 0 ? (
        <EmptyState
          icon={<Printer className="h-6 w-6" aria-hidden="true" />}
          title={esMxMessages.printers.queue.empty}
          description="Aquí verás los tickets de cocina, las cuentas y los cortes de caja."
        />
      ) : (
        <>
          <PillBar
            ariaLabel="Qué tickets mostrar"
            value={filter}
            onValueChange={setFilter}
            items={[
              { id: "all", label: "Todos" },
              { id: "PENDING", label: "Pendientes" },
              { id: "FAILED", label: "No salieron" },
              { id: "PRINTED", label: "Impresos" },
            ]}
          />
          <ul className="divide-y divide-[var(--border-subtle)] rounded-[var(--radius-card)] border border-[var(--border-subtle)]">
            {visible.map((job) => (
              <li
                key={job.id}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3"
              >
                <div className="min-w-0 flex-1 basis-64">
                  <p className="text-base font-medium text-[var(--ink-primary)]">
                    {[PRINT_JOB_TYPE_LABELS[job.jobType], job.orderNumber].filter(Boolean).join(" ")}
                  </p>
                  <p className="text-sm text-[var(--ink-muted)]">
                    {job.printerName},{" "}
                    {formatDateInTimezone(job.createdAt, timeZone, {
                      day: "numeric",
                      month: "short",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </p>
                  {job.errorMessage ? (
                    <p className="text-sm text-[var(--status-danger)]">{job.errorMessage}</p>
                  ) : null}
                </div>
                <span
                  className={cn("w-24 text-sm font-medium", JOB_STATUS[job.status].className)}
                >
                  {JOB_STATUS[job.status].label}
                </span>
                <div className="flex items-center gap-1 sm:w-64 sm:justify-end">
                  {job.printerId && job.status !== "PRINTED" ? (
                    <Button
                      type="button"
                      variant="glass"
                      size="sm"
                      disabled={isPending}
                      onClick={() => onRetry(job.id)}
                    >
                      {esMxMessages.printers.queue.retryJob}
                    </Button>
                  ) : null}
                  <Button type="button" variant="ghost" size="sm" onClick={() => onPreview(job)}>
                    Ver ticket
                  </Button>
                </div>
              </li>
            ))}
            {visible.length === 0 ? (
              <li className="px-5 py-6 text-sm text-[var(--ink-muted)]">Ninguno por ahora</li>
            ) : null}
          </ul>
          {filtered.length > visible.length ? (
            <Button
              type="button"
              variant="ghost"
              className="self-start"
              onClick={() => setShowAll(true)}
            >
              Ver los {filtered.length}
            </Button>
          ) : null}
        </>
      )}
    </section>
  );
}
