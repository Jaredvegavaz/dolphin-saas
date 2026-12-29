"use client";

import { useId, useState } from "react";
import { Button, cn, Input, QuantityStepper } from "@dolphin/ui";
import { formatMxn, type PosOrderLineDto } from "./types";

const EPSILON = 0.0001;

function describeKitchenState(line: PosOrderLineDto): string | null {
  if (line.unsentDeltaQty > EPSILON) {
    return line.unsentDeltaQty < line.qty ? `${line.unsentDeltaQty} sin enviar` : "Sin enviar";
  }
  if (line.unsentDeltaQty < -EPSILON) {
    return `Falta avisar a cocina que se cancelan ${Math.abs(line.unsentDeltaQty)}`;
  }
  return null;
}

/** One dish of the account. Touching it opens its quantity and its note for the kitchen. */
export function PosTicketLine({
  line,
  comboChildren,
  allergens,
  busy,
  open,
  onToggle,
  onQtyChange,
  onSaveNote,
  onDiscount,
  onRemove,
}: {
  line: PosOrderLineDto;
  comboChildren: readonly PosOrderLineDto[];
  allergens: readonly string[];
  busy: boolean;
  open: boolean;
  onToggle: () => void;
  onQtyChange: (qty: number) => void;
  onSaveNote: (note: string) => void;
  onDiscount: () => void;
  onRemove: () => void;
}) {
  const detailsId = useId();
  const [note, setNote] = useState(line.kitchenNote ?? "");
  const totalCents =
    comboChildren.length > 0
      ? comboChildren.reduce((sum, child) => sum + child.subtotalInclCents, 0)
      : line.subtotalInclCents;
  const choices = [
    ...line.modifiers.map((modifier) => modifier.name),
    ...comboChildren.map(({ productNameSnapshot, modifiers }) =>
      modifiers.length > 0
        ? `${productNameSnapshot} (${modifiers.map((modifier) => modifier.name).join(", ")})`
        : productNameSnapshot,
    ),
  ].join(", ");
  const kitchenState = describeKitchenState(line);

  return (
    <li className="border-b border-[var(--border-subtle)]">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={detailsId}
        onClick={onToggle}
        className="spatial-focus-ring spatial-hover-surface -mx-2 grid min-h-14 w-[calc(100%+1rem)] cursor-pointer grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-x-1 rounded-[var(--radius-control)] px-2 py-2.5 text-left"
      >
        <span className="self-start text-base font-semibold tabular-nums text-[var(--ink-primary)]">
          {line.qty}
        </span>
        <span className="flex min-w-0 flex-col self-start">
          <span className="text-base font-medium break-words text-[var(--ink-primary)]">
            {line.productNameSnapshot}
          </span>
          {choices ? <span className="text-sm text-[var(--ink-muted)]">{choices}</span> : null}
          {line.kitchenNote ? (
            <span className="text-sm text-[var(--status-warning)]">{line.kitchenNote}</span>
          ) : null}
          {kitchenState ? (
            <span className="text-sm text-[var(--ink-muted)]">{kitchenState}</span>
          ) : null}
        </span>
        <span className="flex flex-col items-end self-start">
          <span className="text-base tabular-nums text-[var(--ink-primary)]">
            {formatMxn(totalCents)}
          </span>
          {line.discountBps > 0 ? (
            <span className="text-sm text-[var(--ink-muted)]">
              -{Math.round(line.discountBps / 100)}%
            </span>
          ) : null}
        </span>
      </button>

      <div id={detailsId} hidden={!open} className={cn(open && "flex flex-col gap-2 pb-3")}>
        {open ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <QuantityStepper
                value={line.qty}
                min={0}
                max={999}
                disabled={busy}
                onValueChange={onQtyChange}
              />
              <Button type="button" variant="ghost" className="px-3" onClick={onDiscount}>
                Descuento
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="px-3 text-[var(--status-danger)]"
                disabled={busy}
                onClick={onRemove}
              >
                {line.sentQty > EPSILON ? "Cancelar" : "Quitar"}
              </Button>
            </div>
            <form
              className="flex items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                onSaveNote(note);
              }}
            >
              <Input
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Nota para cocina"
                aria-label={`Nota para ${line.productNameSnapshot}`}
              />
              <Button type="submit" variant="glass" loading={busy}>
                Guardar
              </Button>
            </form>
            {allergens.length > 0 ? (
              <p className="text-sm text-[var(--ink-muted)]">Contiene: {allergens.join(", ")}</p>
            ) : null}
          </>
        ) : null}
      </div>
    </li>
  );
}
