"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Activity, Banknote, Play, Plus, Printer, RefreshCw } from "lucide-react";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  GlassPanel,
  StatusPill,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from "@dolphin/ui";
import type { PrinterDriverType, PrinterPaperSize } from "@dolphin/db";
import {
  deleteKitchenPrinterAction,
  enqueueTestPrintJobAction,
  retryPrintJobAction,
  toggleKitchenPrinterActiveAction,
} from "@/actions/printing";
import { esMxMessages } from "@/lib/i18n";
import { dispatchPrintJobLocally, getOrCreatePrintDeviceId } from "./browser-bridge";
import { PrinterFormDialog } from "./PrinterFormDialog";
import { PrinterStationsTab } from "./PrinterStationsTab";
import { PrintQueueTab } from "./PrintQueueTab";
import { TicketPreviewModal } from "./TicketPreviewModal";
import type { KitchenPrinterItem, MenuCategoryOption, PrintJobItem } from "./types";

export interface PrintHubClientProps {
  branchName: string;
  timeZone: string;
  printers: KitchenPrinterItem[];
  categories: MenuCategoryOption[];
  initialJobs: PrintJobItem[];
  canManagePrinters: boolean;
}

interface ClaimedJobDto {
  id: string;
  printerDriverType: PrinterDriverType;
  printerPaperSize: PrinterPaperSize;
  payloadText: string;
  escposBase64: string | null;
}

export function PrintHubClient({
  branchName,
  timeZone,
  printers,
  categories,
  initialJobs,
  canManagePrinters,
}: PrintHubClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [polledJobs, setPolledJobs] = useState<PrintJobItem[] | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [bridgeActive, setBridgeActive] = useState(false);
  const [bridgeBusy, setBridgeBusy] = useState(false);
  const [deviceId] = useState(() => getOrCreatePrintDeviceId());
  const [formOpen, setFormOpen] = useState(false);
  const [editingPrinter, setEditingPrinter] = useState<KitchenPrinterItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<KitchenPrinterItem | null>(null);
  const [previewJob, setPreviewJob] = useState<PrintJobItem | null>(null);
  const processingRef = useRef(false);

  const jobs = polledJobs ?? initialJobs;

  const categoryNameMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories],
  );

  const refreshQueue = useCallback(async () => {
    try {
      const res = await fetch("/api/print/jobs", { cache: "no-store" });
      if (!res.ok) return;
      const payload = (await res.json()) as { jobs?: PrintJobItem[] };
      if (Array.isArray(payload.jobs)) {
        setPolledJobs(payload.jobs);
      }
    } catch {
      // Transient polling errors are ignored; next interval retries.
    }
  }, []);

  const runBridgeCycle = useCallback(async () => {
    if (processingRef.current) return;
    processingRef.current = true;
    setBridgeBusy(true);

    try {
      const claimRes = await fetch("/api/print/jobs/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId, limit: 5 }),
      });
      if (!claimRes.ok) {
        await refreshQueue();
        return;
      }

      const data = (await claimRes.json()) as { jobs?: ClaimedJobDto[] };
      for (const job of data.jobs ?? []) {
        try {
          await dispatchPrintJobLocally({
            driverType: job.printerDriverType,
            paperSize: job.printerPaperSize,
            payloadText: job.payloadText,
            escposBase64: job.escposBase64,
          });
          await fetch(`/api/print/jobs/${job.id}/ack`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: "PRINTED", deviceId }),
          });
        } catch (err) {
          const message =
            err instanceof Error ? err.message : "Error al despachar ticket";
          await fetch(`/api/print/jobs/${job.id}/ack`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              status: "FAILED",
              deviceId,
              errorMessage: message.slice(0, 480),
            }),
          });
        }
      }
      await refreshQueue();
    } finally {
      processingRef.current = false;
      setBridgeBusy(false);
    }
  }, [deviceId, refreshQueue]);

  useEffect(() => {
    if (!bridgeActive) return;
    const immediate = window.setTimeout(() => void runBridgeCycle(), 0);
    const timer = window.setInterval(() => void runBridgeCycle(), 4000);
    return () => {
      window.clearTimeout(immediate);
      window.clearInterval(timer);
    };
  }, [bridgeActive, runBridgeCycle]);

  const filteredJobs = useMemo(
    () => (statusFilter === "all" ? jobs : jobs.filter((j) => j.status === statusFilter)),
    [jobs, statusFilter],
  );
  const pendingCount = jobs.filter((j) => j.status === "PENDING").length;
  const failedCount = jobs.filter((j) => j.status === "FAILED").length;

  return (
    <div className="flex flex-col gap-5">
      <GlassPanel plane={2} radius="window" className="flex flex-col gap-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
              {esMxMessages.printers.title}
            </h1>
            <p className="text-sm text-[var(--ink-secondary)]">
              Sucursal {branchName} · Cola cloud-safe en 2 fases (Navegador / WebUSB / RawBT)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="glass" size="sm">
              <Link href="/app/caja">
                <Banknote className="h-4 w-4" aria-hidden="true" />
                <span>Caja y turnos</span>
              </Link>
            </Button>
            {canManagePrinters ? (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  setEditingPrinter(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{esMxMessages.printers.stations.new}</span>
              </Button>
            ) : null}
          </div>
        </div>

        <GlassPanel plane={1} radius="card" className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <Activity
              className={`h-5 w-5 ${bridgeActive ? "text-[var(--status-available)]" : "text-[var(--ink-muted)]"}`}
              aria-hidden="true"
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[var(--ink-primary)]">
                  Estación puente local (2 fases)
                </span>
                <StatusPill variant={bridgeActive ? "available" : "neutral"}>
                  {bridgeActive ? "Escuchando cada 4s" : "En pausa"}
                </StatusPill>
                <Badge variant="neutral" size="sm">ID: {deviceId}</Badge>
              </div>
              <p className="text-xs text-[var(--ink-secondary)]">
                Reclama trabajos PENDING → imprime localmente → confirma PRINTED o FAILED
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Switch
              checked={bridgeActive}
              onCheckedChange={setBridgeActive}
              aria-label="Activar puente de impresión local"
            />
            <Button
              type="button"
              variant="glass"
              size="sm"
              loading={bridgeBusy}
              onClick={() => void runBridgeCycle()}
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>Procesar cola ahora</span>
            </Button>
          </div>
        </GlassPanel>

        <Tabs defaultValue="stations" className="w-full">
          <TabsList>
            <TabsTrigger value="stations">
              <Printer className="mr-1.5 h-4 w-4" aria-hidden="true" />
              <span>Estaciones ({printers.length})</span>
            </TabsTrigger>
            <TabsTrigger value="queue">
              <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
              <span>
                Cola ({pendingCount} pend.{failedCount > 0 ? ` · ${failedCount} err.` : ""})
              </span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="stations" className="mt-4">
            <PrinterStationsTab
              printers={printers}
              categoryNameMap={categoryNameMap}
              canManagePrinters={canManagePrinters}
              isPending={isPending}
              onToggleActive={(printerId, next) => {
                startTransition(async () => {
                  const res = await toggleKitchenPrinterActiveAction({ printerId, isActive: next });
                  if (!res.ok) {
                    toast.error(res.error);
                    return;
                  }
                  router.refresh();
                });
              }}
              onTestPrint={(printerId) => {
                startTransition(async () => {
                  const res = await enqueueTestPrintJobAction({ printerId });
                  if (!res.ok) {
                    toast.error(res.error);
                    return;
                  }
                  toast.success(esMxMessages.printers.testTicket.success);
                  await refreshQueue();
                  router.refresh();
                });
              }}
              onEdit={(printer) => {
                setEditingPrinter(printer);
                setFormOpen(true);
              }}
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
              onRetry={(jobId) => {
                startTransition(async () => {
                  const res = await retryPrintJobAction({ jobId });
                  if (!res.ok) {
                    toast.error(res.error);
                    return;
                  }
                  toast.success("Trabajo reencolado como PENDING");
                  await refreshQueue();
                  router.refresh();
                });
              }}
            />
          </TabsContent>
        </Tabs>
      </GlassPanel>

      <PrinterFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editingPrinter={editingPrinter}
        categories={categories}
      />
      <TicketPreviewModal job={previewJob} onClose={() => setPreviewJob(null)} />

      <Dialog open={deleteTarget !== null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Eliminar estación de impresión</DialogTitle>
            <DialogDescription>
              ¿Seguro que deseas eliminar &ldquo;{deleteTarget?.name}&rdquo;? Los tickets
              históricos conservarán su texto pero quedarán sin estación asignada.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="glass" disabled={isPending} onClick={() => setDeleteTarget(null)}>
              {esMxMessages.common.cancel}
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={isPending}
              onClick={() => {
                if (!deleteTarget) return;
                startTransition(async () => {
                  const res = await deleteKitchenPrinterAction({ printerId: deleteTarget.id });
                  if (!res.ok) {
                    toast.error(res.error);
                    return;
                  }
                  toast.success("Estación eliminada");
                  setDeleteTarget(null);
                  router.refresh();
                });
              }}
            >
              <span>{esMxMessages.common.delete}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
