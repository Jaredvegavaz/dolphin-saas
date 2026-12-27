"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { formatCentsToMxn, toDecimal } from "@dolphin/domain";
import { Badge, Button, FormField, GlassPanel, Input, StatusPill, toast } from "@dolphin/ui";
import { completePrepBatchOrderAction } from "@/actions/inventory-prep-batches";
import { cancelPrepBatchOrderAction } from "@/actions/inventory-recipes";
import { describeQuantity } from "@/lib/quantities";
import {
  BATCH_STATE_LABELS,
  formatInventoryTimestamp,
  formatQty,
  isOpenBatch,
} from "./inventory-utils";
import type { PrepBatchOrderDto } from "./types";

interface PrepBatchListPanelProps {
  title: string;
  batches: PrepBatchOrderDto[];
  timezone: string;
  canOperateFloor: boolean;
}

export function PrepBatchListPanel({
  title,
  batches,
  timezone,
  canOperateFloor,
}: PrepBatchListPanelProps) {
  const router = useRouter();
  const [actualQtyMap, setActualQtyMap] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  async function handleCompleteBatch(batch: PrepBatchOrderDto) {
    const producedQty = actualQtyMap[batch.id] ?? formatQty(batch.plannedQty, 4);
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
    <section className="flex flex-col gap-2.5">
      <h3 className="text-sm font-semibold text-[var(--ink-primary)]">{title}</h3>
      <div className="flex flex-col gap-3">
        {batches.map((batch) => {
          const isOpen = isOpenBatch(batch.state);
          const actualInput = actualQtyMap[batch.id] ?? formatQty(batch.plannedQty, 2);
          const yieldVariance = toDecimal(batch.producedQty).minus(toDecimal(batch.plannedQty));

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
                    label={`¿Cuánto salió? (${batch.uomSymbol}) Lo planeado: ${describeQuantity(batch.plannedQty, batch.uomSymbol)}`}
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
                    <div className="flex w-full flex-wrap justify-between gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busyId === batch.id}
                        onClick={() => handleCancelBatch(batch.id)}
                      >
                        <span>Cancelar lote</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="brand"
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
                    <div className="text-xs text-[var(--ink-muted)]">Planeado</div>
                    <div className="tabular-nums text-xs font-semibold text-[var(--ink-primary)]">
                      {describeQuantity(batch.plannedQty, batch.uomSymbol)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[var(--ink-muted)]">Real obtenido</div>
                    <div className="tabular-nums text-xs font-semibold text-[var(--ink-primary)]">
                      {describeQuantity(batch.producedQty, batch.uomSymbol)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[var(--ink-muted)]">Costo lote</div>
                    <div className="tabular-nums text-xs font-semibold text-[var(--ink-primary)]">
                      {formatCentsToMxn(batch.totalInputCents)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[var(--ink-muted)]">
                      {batch.state === "DONE" ? "Costo promedio" : "Diferencia"}
                    </div>
                    <div className="tabular-nums text-xs font-semibold text-[var(--status-available)]">
                      {batch.state === "DONE"
                        ? `${formatCentsToMxn(batch.unitOutputCents)}/${batch.uomSymbol}`
                        : describeQuantity(yieldVariance.toString(), batch.uomSymbol)}
                    </div>
                  </div>
                </div>
              )}

              <div className="tabular-nums text-xs text-[var(--ink-muted)]">
                {formatInventoryTimestamp(batch.finishedAt ?? batch.createdAt, timezone)} ·{" "}
                {batch.createdByName}
              </div>
            </GlassPanel>
          );
        })}
      </div>
    </section>
  );
}
