"use client";

import { useState } from "react";
import { Printer } from "lucide-react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  toast,
} from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";
import { printTextOnThisDevice } from "./browser-bridge";
import { describePrintJob } from "./PrintQueue";
import type { PrintJobItem } from "./types";

interface TicketPreviewModalProps {
  job: PrintJobItem | null;
  isPending: boolean;
  onRetry: (jobId: string) => void;
  onClose: () => void;
}

/** The ticket as it comes out on paper, with the way to print it again. */
export function TicketPreviewModal({ job, isPending, onRetry, onClose }: TicketPreviewModalProps) {
  const [printing, setPrinting] = useState(false);
  if (!job) return null;
  const { payloadText, printerPaperSize } = job;
  const canRetry = job.printerId !== null && job.status !== "PRINTED";

  async function handleLocalPrint() {
    setPrinting(true);
    try {
      await printTextOnThisDevice(payloadText, printerPaperSize);
      toast.success("Ticket enviado a la impresora de este equipo");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No pudimos imprimir en este equipo");
    } finally {
      setPrinting(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{describePrintJob(job)}</DialogTitle>
          <DialogDescription>{job.printerName}</DialogDescription>
        </DialogHeader>
        {job.errorMessage ? (
          <p className="mt-3 text-sm text-[var(--status-danger)]">{job.errorMessage}</p>
        ) : null}
        <pre
          tabIndex={0}
          aria-label="Contenido del ticket"
          className="spatial-focus-ring mt-4 max-h-80 overflow-auto rounded-[var(--radius-card)] border border-[var(--border-subtle)] p-4 font-mono text-xs leading-relaxed text-[var(--ink-primary)]"
        >
          {payloadText}
        </pre>
        <DialogFooter>
          <Button
            type="button"
            variant={canRetry ? "glass" : "primary"}
            loading={printing}
            onClick={() => void handleLocalPrint()}
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>{canRetry ? "Imprimir aquí" : esMxMessages.common.print}</span>
          </Button>
          {canRetry ? (
            <Button
              type="button"
              variant="primary"
              loading={isPending}
              onClick={() => onRetry(job.id)}
            >
              {esMxMessages.printers.queue.retryJob}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
