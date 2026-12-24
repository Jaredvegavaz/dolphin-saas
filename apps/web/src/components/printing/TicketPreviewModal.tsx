"use client";

import { useState } from "react";
import { Printer } from "lucide-react";
import {
  Badge,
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
import { dispatchPrintJobLocally } from "./browser-bridge";
import { PRINT_JOB_TYPE_LABELS, type PrintJobItem } from "./types";

export interface TicketPreviewModalProps {
  job: PrintJobItem | null;
  onClose: () => void;
}

export function TicketPreviewModal({ job, onClose }: TicketPreviewModalProps) {
  const [printing, setPrinting] = useState(false);

  async function handleLocalPrint() {
    if (!job) return;
    setPrinting(true);
    try {
      await dispatchPrintJobLocally({
        driverType: job.printerDriverType,
        paperSize: job.printerPaperSize,
        payloadText: job.payloadText,
        escposBase64: job.escposBase64,
      });
      toast.success("Ticket enviado a impresión local");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "No se pudo imprimir localmente",
      );
    } finally {
      setPrinting(false);
    }
  }

  return (
    <Dialog open={job !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Vista previa de ticket</DialogTitle>
          <DialogDescription>
            {job
              ? `${job.printerName} · ${PRINT_JOB_TYPE_LABELS[job.jobType]} · ${job.printerPaperSize === "MM_58" ? "58mm" : "80mm"}`
              : ""}
          </DialogDescription>
        </DialogHeader>

        {job ? (
          <div className="mt-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="neutral" size="sm">
                Driver {job.printerDriverType}
              </Badge>
              {job.claimedByDevice ? (
                <Badge variant="occupied" size="sm">
                  Dispositivo: {job.claimedByDevice}
                </Badge>
              ) : null}
              {job.escposBase64 ? (
                <Badge variant="available" size="sm">
                  Listo para imprimir
                </Badge>
              ) : null}
            </div>

            <pre className="max-h-80 overflow-auto rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--glass-plane-1)] p-4 font-mono text-xs leading-relaxed text-[var(--ink-primary)]">
              {job.payloadText}
            </pre>

            <DialogFooter>
              <Button
                type="button"
                variant="glass"
                loading={printing}
                onClick={() => void handleLocalPrint()}
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>{esMxMessages.common.print}</span>
              </Button>
              <Button type="button" variant="primary" onClick={onClose}>
                <span>{esMxMessages.common.close}</span>
              </Button>
            </DialogFooter>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
