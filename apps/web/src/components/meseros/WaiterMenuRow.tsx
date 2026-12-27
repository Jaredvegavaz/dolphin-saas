"use client";

import { Minus, Plus, TriangleAlert } from "lucide-react";
import { Button, cn } from "@dolphin/ui";
import { formatMenuPrice, type PosCatalogItemDto } from "@/components/pos/types";
import { describeDraftLine, type DraftRoundLine } from "./useRoundDraft";

export function hasOptions(item: PosCatalogItemDto): boolean {
  return (
    item.variants.length > 0 ||
    item.modifierGroups.length > 0 ||
    (item.itemType === "COMBO" && item.comboGroups.length > 0)
  );
}

/** One dish of the menu: tap the name for notes and options, or use the buttons for more or less. */
export function WaiterMenuRow({
  item,
  draftLines,
  showsAllergens,
  onOpen,
  onAdd,
  onRemove,
}: {
  item: PosCatalogItemDto;
  /** Lines of this dish already in the round. */
  draftLines: DraftRoundLine[];
  /** Somebody at the table has an allergy. */
  showsAllergens: boolean;
  onOpen: () => void;
  onAdd: () => void;
  onRemove: () => void;
}) {
  const qty = draftLines.reduce((sum, line) => sum + line.qty, 0);
  const chosen = draftLines.map(describeDraftLine).filter(Boolean).join("; ");
  const detail = [
    formatMenuPrice(item.basePriceCents),
    chosen || (hasOptions(item) ? "con opciones" : null),
  ]
    .filter(Boolean)
    .join(", ");
  const allergens =
    item.allergenTags.join(", ") || (item.hasMedicalAllergyWarning ? "revisar" : "");

  return (
    <li className="flex min-h-19 items-center gap-3 pr-4">
      <button
        type="button"
        disabled={item.snoozed}
        onClick={onOpen}
        className="spatial-focus-ring flex min-w-0 flex-1 cursor-pointer flex-col self-stretch justify-center py-2.5 pl-4 text-left disabled:cursor-not-allowed"
      >
        <span
          className={cn(
            "text-base font-medium leading-snug",
            item.snoozed ? "text-[var(--ink-muted)]" : "text-[var(--ink-primary)]",
          )}
        >
          {item.name}
        </span>
        {item.snoozed ? (
          <span className="text-sm text-[var(--status-danger)]">Agotado</span>
        ) : (
          <span className="text-sm tabular-nums text-[var(--ink-muted)]">{detail}</span>
        )}
        {showsAllergens && allergens ? (
          <span className="inline-flex items-center gap-1.5 text-sm text-[var(--status-warning)]">
            <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Alérgenos: {allergens}
          </span>
        ) : null}
      </button>
      {item.snoozed ? null : (
        <div className="flex shrink-0 items-center gap-1">
          {qty > 0 ? (
            <>
              <Button
                type="button"
                variant="glass"
                size="icon"
                aria-label={`Quitar uno de ${item.name}`}
                onClick={onRemove}
              >
                <Minus className="h-5 w-5" aria-hidden="true" />
              </Button>
              <span className="min-w-8 text-center text-lg font-semibold tabular-nums">{qty}</span>
            </>
          ) : null}
          <Button
            type="button"
            variant={qty > 0 ? "primary" : "glass"}
            size="icon"
            aria-label={`Agregar ${item.name}`}
            onClick={onAdd}
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
          </Button>
        </div>
      )}
    </li>
  );
}
