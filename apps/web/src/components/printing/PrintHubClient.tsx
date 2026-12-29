"use client";

import { useCallback, useState } from "react";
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
import { ScreenHeader } from "@/components/screen/ScreenHeader";
import { esMxMessages } from "@/lib/i18n";
import { useLiveRefresh } from "@/lib/realtime/use-live-refresh";
import { useActionTransition } from "@/lib/use-action-transition";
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
  /** A manager gets here from Ajustes; the cashier, from the register. */
  canOpenSettings: boolean;
}

export function PrintHubClient({
  timeZone,
  printers,
  initialJobs,
  canManagePrinters,
  canOpenSettings,
}: PrintHubClientProps) {
  const router = useRouter();
  const device = usePrintDevice();
  const [isPending, startTransition] = useActionTransition();
  const [polledJobs, setPolledJobs] = useState<PrintJobItem[] | null>(null);
  const [editing, setEditing] = useState<KitchenPrinterItem | "new" | null>(null);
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
      setPreviewJob(null);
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
        backHref={canOpenSettings ? "/app/configuracion" : undefined}
        primary={
          canManagePrinters
            ? {
                label: esMxMessages.printers.stations.new,
                icon: <Plus className="h-4 w-4" aria-hidden="true" />,
                onSelect: () => setEditing("new"),
              }
            : null
        }
      />

      <PrinterList
        printers={printers}
        canManagePrinters={canManagePrinters}
        isPending={isPending}
        onTestPrint={handleTestPrint}
        onOpen={setEditing}
      />
      <PrintQueue jobs={jobs} timeZone={timeZone} onOpen={setPreviewJob} />

      <PrinterFormDialog
        printer={editing}
        isTesting={isPending}
        onTestPrint={handleTestPrint}
        onDelete={(printer) => {
          setEditing(null);
          setDeleteTarget(printer);
        }}
        onClose={() => setEditing(null)}
      />
      <TicketPreviewModal
        job={previewJob}
        isPending={isPending}
        onRetry={handleRetry}
        onClose={() => setPreviewJob(null)}
      />

      <Dialog open={deleteTarget !== null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>¿Eliminar {deleteTarget?.name}?</DialogTitle>
            <DialogDescription>
              {deleteTarget && deleteTarget.kitchenNames.length > 0
                ? `Estas cocinas volverán a usar su pantalla: ${deleteTarget.kitchenNames.join(", ")}.`
                : "Ya no saldrán tickets en ella."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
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
