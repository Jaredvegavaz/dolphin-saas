"use client";

import { Minus, Plus, Send } from "lucide-react";
import { Button, GlassPanel, Input } from "@dolphin/ui";
import { esMxMessages } from "@dolphin/i18n";
import { formatMxn, type PosCatalogItemDto } from "@/components/pos/types";
import type { WaiterDraftSelection } from "./WaiterItemSheet";

export interface DraftRoundLine {
  clientLineUuid: string;
  menuItem: PosCatalogItemDto;
  variantId: string | null;
  variantName: string | null;
  orderCourseId: string | null;
  qty: number;
  selectedModifiers: WaiterDraftSelection["selectedModifiers"];
  comboSelections: WaiterDraftSelection["comboSelections"];
  modifierSummary: string | null;
  unitEstimatedCents: number;
  kitchenNote: string | null;
}

export interface DraftRoundTrayProps {
  draftLines: DraftRoundLine[];
  roundNote: string;
  onRoundNoteChange: (next: string) => void;
  onAdjustQty: (clientLineUuid: string, delta: number) => void;
  onSubmit: () => void;
  submitting: boolean;
  isOnline: boolean;
}

export function DraftRoundTray({
  draftLines,
  roundNote,
  onRoundNoteChange,
  onAdjustQty,
  onSubmit,
  submitting,
  isOnline,
}: DraftRoundTrayProps) {
  if (draftLines.length === 0) {
    return null;
  }

  const totalCount = draftLines.reduce((acc, l) => acc + l.qty, 0);
  const totalEstimatedCents = draftLines.reduce(
    (acc, l) => acc + l.unitEstimatedCents * l.qty,
    0,
  );

  return (
    <GlassPanel
      plane={3}
      radius="sheet"
      className="sticky bottom-3 z-20 flex flex-col gap-3 border border-[var(--accent-secondary)] p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-[var(--ink-primary)]">
          Ronda por enviar ({totalCount})
        </span>
        <span className="tabular-nums text-sm font-semibold text-[var(--accent-secondary)]">
          Est. {formatMxn(totalEstimatedCents)}
        </span>
      </div>

      <ul className="flex max-h-40 flex-col gap-2 overflow-y-auto">
        {draftLines.map((line) => (
          <li
            key={line.clientLineUuid}
            className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--glass-plane-1)] px-2.5 py-2"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-[var(--ink-primary)]">
                {line.menuItem.name}
                {line.variantName ? ` · ${line.variantName}` : ""}
              </p>
              {line.modifierSummary || line.kitchenNote ? (
                <p className="truncate text-[11px] text-[var(--ink-secondary)]">
                  {[line.modifierSummary, line.kitchenNote].filter(Boolean).join(" · ")}
                </p>
              ) : null}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label={`Quitar uno de ${line.menuItem.name}`}
                onClick={() => onAdjustQty(line.clientLineUuid, -1)}
                className="spatial-focus-ring inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--glass-plane-2)] text-[var(--ink-primary)]"
              >
                <Minus className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="tabular-nums min-w-6 text-center text-sm font-semibold">
                {line.qty}
              </span>
              <button
                type="button"
                aria-label={`Sumar uno a ${line.menuItem.name}`}
                onClick={() => onAdjustQty(line.clientLineUuid, 1)}
                className="spatial-focus-ring inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--glass-plane-2)] text-[var(--ink-primary)]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </li>
        ))}
      </ul>

      <Input
        value={roundNote}
        onChange={(e) => onRoundNoteChange(e.target.value)}
        placeholder="Nota general o alerta de alergia para la ronda..."
        aria-label="Nota general de ronda"
      />

      <Button
        type="button"
        variant="primary"
        size="lg"
        loading={submitting}
        onClick={onSubmit}
        className="min-h-12 w-full"
      >
        <Send className="h-4 w-4" aria-hidden="true" />
        <span>
          {isOnline ? esMxMessages.waiter.actions.sendToKitchen : "Guardar ronda sin conexión"}
        </span>
      </Button>
    </GlassPanel>
  );
}
