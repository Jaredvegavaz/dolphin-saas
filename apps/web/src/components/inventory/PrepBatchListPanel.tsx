"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatCentsToMxn } from "@dolphin/domain";
import { Button, FormField, Input, toast } from "@dolphin/ui";
import { completePrepBatchOrderAction } from "@/actions/inventory-prep-batches";
import { cancelPrepBatchOrderAction } from "@/actions/inventory-recipes";
import { formatMoment } from "@/lib/moments";
import { describeQuantity } from "@/lib/quantities";
import { joinFacts } from "@/lib/text";
import { formatQty, isOpenBatch } from "./inventory-utils";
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
        `Listo. Cada ${batch.uomSymbol} te costó ${formatCentsToMxn(res.data.unitOutputCents)}`,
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
      toast.success("Preparación cancelada");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="flex flex-col gap-1">
      <h3 className="text-sm font-semibold text-[var(--ink-primary)]">{title}</h3>
      <ul className="flex flex-col divide-y divide-[var(--border-subtle)]">
        {batches.map((batch) => {
          const busy = busyId === batch.id;
          const when = formatMoment(batch.finishedAt ?? batch.createdAt, timezone);
          return (
            <li key={batch.id} className="flex flex-col gap-3 py-3">
              <div className="flex items-start justify-between gap-3">
                <span className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium text-[var(--ink-primary)]">
                    {batch.outputItemName}
                  </span>
                  <span className="text-sm text-[var(--ink-secondary)]">
                    {joinFacts([
                      batch.state === "CANCELLED" && "cancelada",
                      batch.state === "DONE" &&
                        `salieron ${describeQuantity(batch.producedQty, batch.uomSymbol)}`,
                      when,
                      batch.createdByName,
                    ])}
                  </span>
                </span>
                {batch.state === "DONE" ? (
                  <span className="tabular-nums shrink-0 text-sm text-[var(--ink-secondary)]">
                    {formatCentsToMxn(batch.unitOutputCents)} cada {batch.uomSymbol}
                  </span>
                ) : null}
              </div>

              {isOpenBatch(batch.state) ? (
                <div className="flex flex-wrap items-end gap-2">
                  <FormField
                    label={`¿Cuánto salió? (${batch.uomSymbol})`}
                    className="min-w-36 flex-1"
                  >
                    <Input
                      tabularNums
                      inputMode="decimal"
                      value={actualQtyMap[batch.id] ?? formatQty(batch.plannedQty, 2)}
                      disabled={!canOperateFloor || busy}
                      onChange={(event) =>
                        setActualQtyMap((prev) => ({ ...prev, [batch.id]: event.target.value }))
                      }
                    />
                  </FormField>
                  {canOperateFloor ? (
                    <>
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => handleCancelBatch(batch.id)}
                      >
                        Cancelar
                      </Button>
                      <Button
                        type="button"
                        variant="brand"
                        loading={busy}
                        onClick={() => handleCompleteBatch(batch)}
                      >
                        Ya quedó
                      </Button>
                    </>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
