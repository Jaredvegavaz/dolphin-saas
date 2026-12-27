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
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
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
import { PrinterStationsTab } from "./PrinterStationsTab";
import { PrintQueueTab } from "./PrintQueueTab";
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
  const [statusFilter, setStatusFilter] = useState<string>("all");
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

  const filteredJobs = useMemo(
    () => (statusFilter === "all" ? jobs : jobs.filter((j) => j.status === statusFilter)),
    [jobs, statusFilter],
  );
  const failedCount = jobs.filter((j) => j.status === "FAILED").length;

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
    <GlassPanel plane={2} radius="window" className="flex flex-col gap-4 p-4 sm:p-6">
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

      <Tabs defaultValue="printers" className="w-full">
        <TabsList>
          <TabsTrigger value="printers">Impresoras</TabsTrigger>
          <TabsTrigger value="queue">
            {failedCount > 0 ? `Tickets (${failedCount} no salieron)` : "Tickets"}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="printers" className="mt-4">
          <PrinterStationsTab
            printers={printers}
            canManagePrinters={canManagePrinters}
            isPending={isPending}
            onTestPrint={handleTestPrint}
            onEdit={openForm}
            onDelete={setDeleteTarget}
          />
        </TabsContent>

        <TabsContent value="queue" className="mt-4">
          <PrintQueueTab
            jobs={jobs}
            filteredJobs={filteredJobs}
            statusFilter={statusFilter}
            timeZone={timeZone}
            isPending={isPending}
            onFilterChange={setStatusFilter}
            onRefresh={() => void refreshQueue()}
            onPreview={setPreviewJob}
            onRetry={handleRetry}
          />
        </TabsContent>
      </Tabs>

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
