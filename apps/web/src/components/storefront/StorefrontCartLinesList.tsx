"use client";

import { Trash2 } from "lucide-react";
import { GlassPanel, QuantityStepper } from "@dolphin/ui";
import { formatMxn } from "@/components/pos/types";
import type { StorefrontCartDraftItem } from "./StorefrontItemSheet";

export function StorefrontCartLinesList({
  lines,
  onUpdateQty,
  onRemoveItem,
}: {
  lines: StorefrontCartDraftItem[];
  onUpdateQty: (localId: string, qty: number) => void;
  onRemoveItem: (localId: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      {lines.map((line) => (
        <GlassPanel
          key={line.localId}
          plane={1}
          radius="card"
          className="flex flex-col gap-2 p-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--ink-primary)]">
                {line.menuItem.name}
                {line.variantName ? ` · ${line.variantName}` : ""}
              </p>
              {line.summaryText ? (
                <p className="text-xs text-[var(--ink-secondary)]">
                  {line.summaryText}
                </p>
              ) : null}
              {line.customerNote ? (
                <p className="mt-0.5 text-xs italic text-[var(--ink-muted)]">
                  Nota: {line.customerNote}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              aria-label={`Quitar ${line.menuItem.name}`}
              onClick={() => onRemoveItem(line.localId)}
              className="spatial-focus-ring inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-[var(--ink-muted)] hover:bg-[var(--status-danger-soft)] hover:text-[var(--status-danger)]"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <QuantityStepper
              value={line.qty}
              min={1}
              max={50}
              onValueChange={(next) => onUpdateQty(line.localId, next)}
            />
            <span className="tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
              {formatMxn(line.unitEstimatedCents * line.qty)}
            </span>
          </div>
        </GlassPanel>
      ))}
    </div>
  );
}
