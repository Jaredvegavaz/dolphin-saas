"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  GlassPanel,
  toast,
} from "@dolphin/ui";
import {
  deleteKitchenPrinterAction,
  enqueueTestPrintJobAction,
  retryPrintJobAction,
} from "@/actions/printing";
import { KitchenPrinterLinks } from "@/components/kitchens/KitchenPrinterLinks";
import { ScreenHeader } from "@/components/screen/ScreenHeader";
import { esMxMessages } from "@/lib/i18n";
import { useLiveRefresh } from "@/lib/realtime/use-live-refresh";
import { disconnectPrinterFromDevice, usePrintDevice } from "./print-device";
import { PrinterFormDialog } from "./PrinterFormDialog";
import { PrinterList } from "./PrinterList";
import { PrintQueue } from "./PrintQueue";
import { TicketPreviewModal } from "./TicketPreviewModal";
import type { KitchenPrinterItem, PrintJobItem } from "./types";

export interface PrintHubClientProps {
  timeZone: string;
  printers: KitchenPrinterItem[];
  initialJobs: PrintJobItem[];
  canManagePrinters: boolean;
  canManageKitchens: boolean;
}

export function PrintHubClient({
  timeZone,
  printers,
  initialJobs,
  canManagePrinters,
  canManageKitchens,
}: PrintHubClientProps) {
  const router = useRouter();
  const device = usePrintDevice();
  const [isPending, startTransition] = useTransition();
  const [polledJobs, setPolledJobs] = useState<PrintJobItem[] | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingPrinter, setEditingPrinter] = useState<KitchenPrinterItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<KitchenPrinterItem | null>(null);
  const [previewJob, setPreviewJob] = useState<PrintJobItem | null>(null);

  const jobs = polledJobs ?? initialJobs;

  const refreshQueue = useCallback(async () => {
    try {
      const res = await fetch("/api/print/jobs", { cache: "no-store" });
      if (!res.ok) return;
      const payload = (await res.json()) as { jobs?: PrintJobItem[] };
      if (Array.isArray(payload.jobs)) setPolledJobs(payload.jobs);
    } catch {
      // The next change refreshes again.
    }
  }, []);

  useLiveRefresh("print", refreshQueue);

  const lastPrintedAt = useMemo(() => {
    const latest = new Map<string, string>();
    // Newest first, so the first one found for each printer is the last it printed.
    for (const { printerId, printedAt } of jobs) {
      if (printerId && printedAt && !latest.has(printerId)) latest.set(printerId, printedAt);
    }
    return latest;
  }, [jobs]);

  function openForm(printer: KitchenPrinterItem | null) {
    setEditingPrinter(printer);
    setFormOpen(true);
  }

  function handleTestPrint(printerId: string) {
    startTransition(async () => {
      const res = await enqueueTestPrintJobAction({ printerId });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        device.printerIds.includes(printerId)
          ? esMxMessages.printers.testTicket.success
          : "Prueba enviada. Saldrá en el equipo que tiene esta impresora.",
      );
      await refreshQueue();
    });
  }

  function handleRetry(jobId: string) {
    startTransition(async () => {
      const res = await retryPrintJobAction({ jobId });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("El ticket se volverá a imprimir");
      await refreshQueue();
    });
  }

  function handleDelete(printer: KitchenPrinterItem) {
    startTransition(async () => {
      const res = await deleteKitchenPrinterAction({ printerId: printer.id });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      disconnectPrinterFromDevice(printer.id);
      toast.success("Impresora eliminada");
      setDeleteTarget(null);
      router.refresh();
    });
  }

  return (
    <GlassPanel plane={2} radius="window" className="flex flex-col gap-5 p-4 sm:p-6">
      <ScreenHeader
        title={esMxMessages.printers.title}
        primary={
          canManagePrinters
            ? {
                label: esMxMessages.printers.stations.new,
                icon: <Plus className="h-4 w-4" aria-hidden="true" />,
                onSelect: () => openForm(null),
              }
            : null
        }
      />
      {canManageKitchens ? <KitchenPrinterLinks current="printers" /> : null}

      <PrinterList
        printers={printers}
        lastPrintedAt={lastPrintedAt}
        timeZone={timeZone}
        canManagePrinters={canManagePrinters}
        isPending={isPending}
        onTestPrint={handleTestPrint}
        onEdit={openForm}
        onDelete={setDeleteTarget}
      />
      {printers.length > 0 || jobs.length > 0 ? (
        <PrintQueue
          jobs={jobs}
          timeZone={timeZone}
          isPending={isPending}
          onRefresh={() => void refreshQueue()}
          onPreview={setPreviewJob}
          onRetry={handleRetry}
        />
      ) : null}

      <PrinterFormDialog
        // A fresh form per printer; reusing it left the fields of the previous one.
        key={formOpen ? (editingPrinter?.id ?? "new") : "closed"}
        open={formOpen}
        onOpenChange={setFormOpen}
        editingPrinter={editingPrinter}
      />
      <TicketPreviewModal job={previewJob} onClose={() => setPreviewJob(null)} />

      <Dialog open={deleteTarget !== null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Eliminar impresora</DialogTitle>
            <DialogDescription>
              ¿Seguro que quieres eliminar &ldquo;{deleteTarget?.name}&rdquo;?
              {deleteTarget && deleteTarget.kitchenNames.length > 0
                ? ` Estas cocinas volverán a usar su pantalla: ${deleteTarget.kitchenNames.join(", ")}.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="glass"
              disabled={isPending}
              onClick={() => setDeleteTarget(null)}
            >
              {esMxMessages.common.cancel}
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={isPending}
              onClick={() => deleteTarget && handleDelete(deleteTarget)}
            >
              <span>{esMxMessages.common.delete}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </GlassPanel>
  );
}
