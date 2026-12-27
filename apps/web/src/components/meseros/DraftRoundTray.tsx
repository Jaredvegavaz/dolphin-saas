"use client";

import { useState } from "react";
import { ChevronUp, Minus, Plus, Send, TriangleAlert } from "lucide-react";
import {
  Button,
  Input,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@dolphin/ui";
import { esMxMessages } from "@dolphin/i18n";
import { formatMxn } from "@/components/pos/types";
import { describeDraftLine, type RoundDraft } from "./useRoundDraft";

export interface DraftRoundTrayProps {
  draft: RoundDraft;
  onSubmit: () => void;
  submitting: boolean;
  isOnline: boolean;
}

/** Bar fixed at the bottom with what is about to be sent, and a sheet to check it first. */
export function DraftRoundTray({ draft, onSubmit, submitting, isOnline }: DraftRoundTrayProps) {
  const [reviewing, setReviewing] = useState(false);
  const { lines, note, allergy, totalQty, totalCents } = draft;
  if (lines.length === 0) return null;

  const sendButton = (
    <Button
      type="button"
      variant="primary"
      size="lg"
      loading={submitting}
      onClick={onSubmit}
      className="w-full"
    >
      <Send className="h-5 w-5" aria-hidden="true" />
      {isOnline ? esMxMessages.waiter.actions.sendToKitchen : "Guardar y enviar al volver la red"}
    </Button>
  );

  return (
    <>
      <div className="h-36" aria-hidden="true" />
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[var(--border-subtle)] bg-[var(--glass-plane-2)] pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-2xl flex-col gap-2 px-4 pt-2 pb-4 sm:px-6">
          <button
            type="button"
            onClick={() => setReviewing(true)}
            className="spatial-focus-ring flex min-h-12 cursor-pointer items-center gap-2 rounded-[var(--radius-control)] text-left"
          >
            <span className="flex flex-1 flex-col">
              <span className="text-base font-medium text-[var(--ink-primary)]">
                {totalQty === 1 ? "1 platillo" : `${totalQty} platillos`}
              </span>
              <span className="inline-flex items-center gap-1 text-sm text-[var(--accent-primary)]">
                {allergy === null ? "Revisar, nota o alergia" : "Revisar, con alergia"}
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              </span>
            </span>
            <span className="text-2xl font-semibold tracking-[-0.02em] tabular-nums text-[var(--ink-primary)]">
              {formatMxn(totalCents)}
            </span>
          </button>
          {sendButton}
        </div>
      </div>

      <Sheet open={reviewing} onOpenChange={setReviewing}>
        <SheetContent side="bottom" className="mx-auto max-h-[88dvh] max-w-lg gap-4 pb-6">
          <SheetHeader>
            <SheetTitle>Lo que vas a enviar</SheetTitle>
            <SheetDescription>
              {totalQty === 1 ? "1 platillo" : `${totalQty} platillos`}, {formatMxn(totalCents)}
            </SheetDescription>
          </SheetHeader>

          <ul className="min-h-0 flex-1 divide-y divide-[var(--border-subtle)] overflow-y-auto">
            {lines.map((line) => (
              <li key={line.clientLineUuid} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-base font-medium text-[var(--ink-primary)]">
                    {line.menuItem.name}
                  </p>
                  {describeDraftLine(line) ? (
                    <p className="text-sm text-[var(--ink-muted)]">{describeDraftLine(line)}</p>
                  ) : null}
                </div>
                <Button
                  type="button"
                  variant="glass"
                  size="icon"
                  aria-label={`Quitar uno de ${line.menuItem.name}`}
                  onClick={() => draft.adjustQty(line.clientLineUuid, -1)}
                >
                  <Minus className="h-5 w-5" aria-hidden="true" />
                </Button>
                <span className="min-w-6 text-center text-base font-semibold tabular-nums">
                  {line.qty}
                </span>
                <Button
                  type="button"
                  variant="glass"
                  size="icon"
                  aria-label={`Sumar uno a ${line.menuItem.name}`}
                  onClick={() => draft.adjustQty(line.clientLineUuid, 1)}
                >
                  <Plus className="h-5 w-5" aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>

          <Input
            value={note}
            onChange={(event) => draft.setNote(event.target.value)}
            placeholder="Nota para cocina"
            aria-label="Nota para cocina"
          />

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant={allergy === null ? "glass" : "danger"}
              aria-pressed={allergy !== null}
              className={allergy === null ? "w-full" : "shrink-0"}
              onClick={() => draft.setAllergy(allergy === null ? "" : null)}
            >
              <TriangleAlert className="h-5 w-5" aria-hidden="true" />
              {allergy === null ? "Avisar alergia" : "Alergia"}
            </Button>
            {allergy !== null ? (
              <Input
                autoFocus
                value={allergy}
                maxLength={120}
                onChange={(event) => draft.setAllergy(event.target.value)}
                placeholder="¿A qué? Ej. mariscos"
                aria-label="Alergia del cliente"
              />
            ) : null}
          </div>
          {sendButton}
        </SheetContent>
      </Sheet>
    </>
  );
}
