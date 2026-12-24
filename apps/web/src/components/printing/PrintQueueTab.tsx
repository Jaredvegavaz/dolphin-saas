"use client";

import { Eye, Printer, RefreshCw, RotateCcw } from "lucide-react";
import { formatDateInTimezone } from "@dolphin/domain";
import { Badge, Button, EmptyState, GlassPanel, StatusPill } from "@dolphin/ui";
import type { PrintJobStatus } from "@dolphin/db";
import { esMxMessages } from "@/lib/i18n";
import { PRINT_JOB_TYPE_LABELS, type PrintJobItem } from "./types";

export interface PrintQueueTabProps {
  jobs: PrintJobItem[];
  filteredJobs: PrintJobItem[];
  statusFilter: string;
  timeZone: string;
  isPending: boolean;
  onFilterChange: (nextFilter: string) => void;
  onRefresh: () => void;
  onPreview: (job: PrintJobItem) => void;
  onRetry: (jobId: string) => void;
}

const JOB_STATUS_BADGE: Record<
  PrintJobStatus,
  { label: string; variant: "available" | "occupied" | "warning" | "danger" }
> = {
  PENDING: { label: esMxMessages.printers.queue.statusPending, variant: "warning" },
  CLAIMED: { label: esMxMessages.printers.queue.statusPrinting, variant: "occupied" },
  PRINTED: { label: esMxMessages.printers.queue.statusPrinted, variant: "available" },
  FAILED: { label: esMxMessages.printers.queue.statusError, variant: "danger" },
};

export function PrintQueueTab({
  jobs,
  filteredJobs,
  statusFilter,
  timeZone,
  isPending,
  onFilterChange,
  onRefresh,
  onPreview,
  onRetry,
}: PrintQueueTabProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "all", label: `Todos (${jobs.length})` },
            { id: "PENDING", label: esMxMessages.printers.queue.statusPending },
            { id: "CLAIMED", label: esMxMessages.printers.queue.statusPrinting },
            { id: "PRINTED", label: esMxMessages.printers.queue.statusPrinted },
            { id: "FAILED", label: esMxMessages.printers.queue.statusError },
          ].map((opt) => (
            <Button
              key={opt.id}
              type="button"
              size="sm"
              variant={statusFilter === opt.id ? "brand" : "glass"}
              onClick={() => onFilterChange(opt.id)}
            >
              {opt.label}
            </Button>
          ))}
        </div>

        <Button type="button" variant="glass" size="sm" onClick={onRefresh}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>{esMxMessages.common.refresh}</span>
        </Button>
      </div>

      {filteredJobs.length === 0 ? (
        <EmptyState
          icon={<Printer className="h-6 w-6" aria-hidden="true" />}
          title={esMxMessages.printers.queue.empty}
          description="Los tickets de cocina, cobro y corte de caja aparecerán aquí."
        />
      ) : (
        <div className="flex flex-col gap-2.5">
          {filteredJobs.map((job) => {
            const statusMeta = JOB_STATUS_BADGE[job.status];
            return (
              <GlassPanel
                key={job.id}
                plane={1}
                radius="card"
                className="flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--ink-primary)]">
                      {job.printerName}
                    </span>
                    <Badge variant="neutral" size="sm">
                      {PRINT_JOB_TYPE_LABELS[job.jobType]}
                    </Badge>
                    <StatusPill variant={statusMeta.variant}>
                      {statusMeta.label}
                    </StatusPill>
                    {job.orderNumber ? (
                      <Badge variant="occupied" size="sm">
                        {job.orderNumber}
                      </Badge>
                    ) : null}
                  </div>
                  <p className="tabular-nums text-xs text-[var(--ink-secondary)]">
                    {formatDateInTimezone(job.createdAt, timeZone, {
                      dateStyle: "short",
                      timeStyle: "medium",
                    })}
                    {job.claimedByDevice ? ` · Dispositivo ${job.claimedByDevice}` : ""}
                  </p>
                  {job.errorMessage ? (
                    <p className="text-xs font-medium text-[var(--status-danger)]">
                      {job.errorMessage}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="glass"
                    size="sm"
                    onClick={() => onPreview(job)}
                  >
                    <Eye className="h-4 w-4" aria-hidden="true" />
                    <span>Ver ticket</span>
                  </Button>
                  {job.status === "FAILED" || job.status === "CLAIMED" ? (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={isPending}
                      onClick={() => onRetry(job.id)}
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      <span>{esMxMessages.printers.queue.retryJob}</span>
                    </Button>
                  ) : null}
                </div>
              </GlassPanel>
            );
          })}
        </div>
      )}
    </div>
  );
}
