"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Unlock } from "lucide-react";
import { formatCentsToMxn } from "@dolphin/domain";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Textarea,
  toast,
} from "@dolphin/ui";
import { openCashSessionAction } from "@/actions/cash";
import { esMxMessages } from "@/lib/i18n";
import {
  createEmptyDenominationCounts,
  type DenominationCounts,
} from "@/schemas/cash";
import { DenominationCounter } from "./DenominationCounter";
import type { PosTerminalItem } from "./types";

export interface OpenShiftDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  terminal: PosTerminalItem | null;
}

export function OpenShiftDialog({
  open,
  onOpenChange,
  terminal,
}: OpenShiftDialogProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [openingCashCents, setOpeningCashCents] = useState(
    terminal?.suggestedFloatCents ?? 0,
  );
  const [counts, setCounts] = useState<DenominationCounts>(() =>
    createEmptyDenominationCounts(),
  );
  const [openingNotes, setOpeningNotes] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen && terminal) {
      setOpeningCashCents(terminal.suggestedFloatCents);
      setCounts(createEmptyDenominationCounts());
      setOpeningNotes("");
      setError(null);
    }
    onOpenChange(nextOpen);
  }

  function handleSubmit() {
    if (!terminal) return;
    setError(null);

    startTransition(async () => {
      const hasAnyCount = Object.values(counts).some((qty) => qty > 0);
      const res = await openCashSessionAction({
        terminalConfigId: terminal.id,
        openingCashCents,
        openingNotes: openingNotes.trim(),
        denominationCounts: hasAnyCount ? counts : undefined,
      });

      if (!res.ok) {
        setError(res.error);
        return;
      }

      toast.success(`Turno ${res.data.code} abierto en ${terminal.name}`);
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{esMxMessages.cash.session.openShift}</DialogTitle>
          <DialogDescription>
            {terminal ? terminal.name : ""} ·{" "}
            {esMxMessages.cash.session.openShiftPrompt}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 flex flex-col gap-4">
          {terminal && terminal.suggestedFloatCents > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--accent-secondary-soft)] px-3.5 py-2.5">
              <span className="text-xs font-medium text-[var(--ink-primary)]">
                Fondo sugerido del corte anterior:
              </span>
              <div className="flex items-center gap-2">
                <Badge variant="occupied" size="sm">
                  {formatCentsToMxn(terminal.suggestedFloatCents)}
                </Badge>
                {openingCashCents !== terminal.suggestedFloatCents ? (
                  <Button
                    type="button"
                    variant="glass"
                    size="sm"
                    onClick={() => {
                      setOpeningCashCents(terminal.suggestedFloatCents);
                      setCounts(createEmptyDenominationCounts());
                    }}
                  >
                    Restaurar sugerido
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}

          <DenominationCounter
            valueCents={openingCashCents}
            counts={counts}
            disabled={isPending}
            label={esMxMessages.cash.session.openingFloat}
            onChange={({ totalCents, counts: nextCounts }) => {
              setOpeningCashCents(totalCents);
              setCounts(nextCounts);
              if (error) setError(null);
            }}
          />

          <FormField
            label={esMxMessages.cash.session.notes}
            htmlFor="opening-notes"
          >
            <Textarea
              id="opening-notes"
              rows={2}
              value={openingNotes}
              disabled={isPending}
              onChange={(e) => setOpeningNotes(e.target.value)}
              placeholder="Ej. Fondo inicial verificado con billetes chicos"
            />
          </FormField>

          {error ? (
            <p
              role="alert"
              className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--status-danger-soft)] px-3 py-2 text-sm font-medium text-[var(--ink-primary)]"
            >
              {error}
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="glass"
            disabled={isPending}
            onClick={() => onOpenChange(false)}
          >
            {esMxMessages.common.cancel}
          </Button>
          <Button
            type="button"
            variant="primary"
            loading={isPending}
            onClick={handleSubmit}
          >
            <Unlock className="h-4 w-4" aria-hidden="true" />
            <span>{esMxMessages.cash.session.confirmOpen}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
