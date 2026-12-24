"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Flame, XCircle } from "lucide-react";
import { formatCentsToMxn, toDecimal } from "@dolphin/domain";
import {
  Badge,
  Button,
  EmptyState,
  FormField,
  GlassPanel,
  Input,
  StatusPill,
  toast,
} from "@dolphin/ui";
import { completePrepBatchOrderAction } from "@/actions/inventory-prep-batches";
import { cancelPrepBatchOrderAction } from "@/actions/inventory-recipes";
import {
  BATCH_STATE_LABELS,
  formatInventoryTimestamp,
  formatQty,
} from "./inventory-utils";
import type { PrepBatchOrderDto } from "./types";

interface PrepBatchListPanelProps {
  batches: PrepBatchOrderDto[];
  timezone: string;
  canOperateFloor: boolean;
}

export function PrepBatchListPanel({
  batches,
  timezone,
  canOperateFloor,
}: PrepBatchListPanelProps) {
  const router = useRouter();
  const [actualQtyMap, setActualQtyMap] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  async function handleCompleteBatch(batch: PrepBatchOrderDto) {
    const producedQty =
      actualQtyMap[batch.id] ?? formatQty(batch.plannedQty, 4);
    setBusyId(batch.id);
    try {
      const res = await completePrepBatchOrderAction({
        batchOrderId: batch.id,
        producedQty,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        `Lote ${batch.reference} completado · Nuevo costo promedio ${formatCentsToMxn(res.data.unitOutputCents)}/${batch.uomSymbol}`,
      );
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleCancelBatch(batchId: string) {
    setBusyId(batchId);
    try {
      const res = await cancelPrepBatchOrderAction({ batchOrderId: batchId });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Lote cancelado");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <GlassPanel
      plane={1}
      radius="card"
      className="flex flex-col gap-3 p-4 sm:p-5 lg:col-span-7"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-[var(--ink-primary)]">
          Órdenes de producción en lote
        </h3>
        <Badge variant="neutral" className="tabular-nums">
          {batches.length}
        </Badge>
      </div>

      {batches.length === 0 ? (
        <EmptyState
          icon={<Flame className="h-6 w-6" aria-hidden="true" />}
          title="No hay órdenes de producción"
          description="Inicia un lote de salsas, fondos o preparaciones para registrar su rendimiento real y actualizar su costo promedio."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {batches.map((batch) => {
            const isOpen =
              batch.state === "DRAFT" ||
              batch.state === "CONFIRMED" ||
              batch.state === "IN_PROGRESS";
            const actualInput =
              actualQtyMap[batch.id] ?? formatQty(batch.plannedQty, 2);
            const yieldVariance = toDecimal(batch.producedQty).minus(
              toDecimal(batch.plannedQty),
            );

            return (
              <GlassPanel
                key={batch.id}
                plane={2}
                radius="control"
                className="flex flex-col gap-3 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--ink-primary)]">
                        {batch.outputItemName}
                      </span>
                      <Badge variant="neutral" className="tabular-nums">
                        {batch.reference}
                      </Badge>
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)]">
                      {batch.recipeName} · {batch.srcZoneName} → {batch.destZoneName}
                    </p>
                  </div>
                  <StatusPill
                    variant={
                      batch.state === "DONE"
                        ? "available"
                        : batch.state === "CANCELLED"
                          ? "danger"
                          : "warning"
                    }
                  >
                    {BATCH_STATE_LABELS[batch.state]}
                  </StatusPill>
                </div>

                {isOpen ? (
                  <div className="flex flex-wrap items-end justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
                    <FormField
                      label={`Cantidad real obtenida (${batch.uomSymbol}) · Planeado ${formatQty(batch.plannedQty, 2)}`}
                      className="min-w-[200px] flex-1"
                    >
                      <Input
                        tabularNums
                        inputMode="decimal"
                        value={actualInput}
                        disabled={!canOperateFloor || busyId === batch.id}
                        onChange={(e) =>
                          setActualQtyMap((prev) => ({
                            ...prev,
                            [batch.id]: e.target.value,
                          }))
                        }
                      />
                    </FormField>

                    {canOperateFloor ? (
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={busyId === batch.id}
                          onClick={() => handleCancelBatch(batch.id)}
                        >
                          <XCircle className="h-4 w-4" aria-hidden="true" />
                          <span>Cancelar</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="primary"
                          loading={busyId === batch.id}
                          onClick={() => handleCompleteBatch(batch)}
                        >
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>Completar lote</span>
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2 rounded-[var(--radius-control)] bg-[var(--surface-subtle)] p-3 sm:grid-cols-4">
                    <div>
                      <div className="text-[11px] text-[var(--ink-muted)]">Planeado</div>
                      <div className="tabular-nums text-xs font-semibold text-[var(--ink-primary)]">
                        {formatQty(batch.plannedQty, 2)} {batch.uomSymbol}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[var(--ink-muted)]">Real obtenido</div>
                      <div className="tabular-nums text-xs font-semibold text-[var(--ink-primary)]">
                        {formatQty(batch.producedQty, 2)} {batch.uomSymbol}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[var(--ink-muted)]">Costo lote</div>
                      <div className="tabular-nums text-xs font-semibold text-[var(--ink-primary)]">
                        {formatCentsToMxn(batch.totalInputCents)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[var(--ink-muted)]">
                        {batch.state === "DONE" ? "Costo promedio" : "Diferencia"}
                      </div>
                      <div className="tabular-nums text-xs font-semibold text-[var(--status-available)]">
                        {batch.state === "DONE"
                          ? `${formatCentsToMxn(batch.unitOutputCents)}/${batch.uomSymbol}`
                          : `${formatQty(yieldVariance.toString(), 2)} ${batch.uomSymbol}`}
                      </div>
                    </div>
                  </div>
                )}

                <div className="tabular-nums text-[11px] text-[var(--ink-muted)]">
                  {formatInventoryTimestamp(batch.finishedAt ?? batch.createdAt, timezone)} ·{" "}
                  {batch.createdByName}
                </div>
              </GlassPanel>
            );
          })}
        </div>
      )}
    </GlassPanel>
  );
}
