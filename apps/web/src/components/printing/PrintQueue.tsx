"use client";

import { useState } from "react";
import { formatDateInTimezone } from "@dolphin/domain";
import type { PrintJobStatus } from "@dolphin/db";
import { Button, cn } from "@dolphin/ui";
import { ListToolbar } from "@/components/screen/ListToolbar";
import { RowButton, RowList } from "@/components/screen/RowList";
import { esMxMessages } from "@/lib/i18n";
import { PRINT_JOB_TYPE_LABELS, type PrintJobItem } from "./types";

interface PrintQueueProps {
  jobs: PrintJobItem[];
  timeZone: string;
  onOpen: (job: PrintJobItem) => void;
}

const FIRST_ROWS = 6;

const { queue } = esMxMessages.printers;

const JOB_STATUS: Record<PrintJobStatus, { label: string; className: string }> = {
  PENDING: { label: queue.statusPending, className: "text-[var(--status-warning)]" },
  CLAIMED: { label: queue.statusPrinting, className: "text-[var(--ink-secondary)]" },
  PRINTED: { label: queue.statusPrinted, className: "text-[var(--ink-muted)]" },
  FAILED: { label: queue.statusError, className: "text-[var(--status-danger)]" },
};

export function describePrintJob(job: PrintJobItem): string {
  return [PRINT_JOB_TYPE_LABELS[job.jobType], job.orderNumber].filter(Boolean).join(" ");
}

/** Latest tickets of the branch, to look at one again or print it once more. */
export function PrintQueue({ jobs, timeZone, onOpen }: PrintQueueProps) {
  const [filter, setFilter] = useState("all");
  const [showAll, setShowAll] = useState(false);
  if (jobs.length === 0) return null;

  const filtered = filter === "all" ? jobs : jobs.filter((job) => job.status === filter);
  const visible = showAll ? filtered : filtered.slice(0, FIRST_ROWS);

  return (
    <section aria-labelledby="print-queue-title" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="print-queue-title" className="text-lg font-semibold text-[var(--ink-primary)]">
          Últimos tickets
        </h2>
        {jobs.length > FIRST_ROWS ? (
          <ListToolbar
            filters={[
              {
                id: "status",
                label: "Mostrar",
                value: filter,
                defaultValue: "all",
                options: [
                  { value: "all", label: "Todos" },
                  { value: "PENDING", label: "Pendientes" },
                  { value: "FAILED", label: "No salieron" },
                  { value: "PRINTED", label: "Impresos" },
                ],
                onChange: setFilter,
              },
            ]}
          />
        ) : null}
      </div>

      {visible.length === 0 ? (
        <p className="text-sm text-[var(--ink-secondary)]">Ninguno por ahora.</p>
      ) : (
        <RowList label="Últimos tickets">
          {visible.map((job) => (
            <RowButton
              key={job.id}
              gridClassName="md:grid-cols-[minmax(0,1fr)_7rem_1rem]"
              title={describePrintJob(job)}
              subtitle={`${job.printerName}, ${formatDateInTimezone(job.createdAt, timeZone, {
                day: "numeric",
                month: "short",
                hour: "numeric",
                minute: "2-digit",
              })}`}
              onOpen={() => onOpen(job)}
            >
              <span className={cn("text-right text-sm", JOB_STATUS[job.status].className)}>
                {JOB_STATUS[job.status].label}
              </span>
            </RowButton>
          ))}
        </RowList>
      )}

      {filtered.length > visible.length ? (
        <Button
          type="button"
          variant="ghost"
          className="-ml-3 self-start"
          onClick={() => setShowAll(true)}
        >
          Ver los {filtered.length}
        </Button>
      ) : null}
    </section>
  );
}
