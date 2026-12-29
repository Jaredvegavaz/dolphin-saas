"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { formatCentsToMxn } from "@dolphin/domain";
import {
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
import { FormError } from "@/components/screen/FormError";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { esMxMessages } from "@/lib/i18n";
import { CashAmountField, type CashAmount } from "./CashAmountField";
import type { PosTerminalItem } from "./types";

const { session: copy } = esMxMessages.cash;

interface OpenShiftDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  terminal: PosTerminalItem | null;
}

export function OpenShiftDialog({ open, onOpenChange, terminal }: OpenShiftDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{copy.openShift}</DialogTitle>
          <DialogDescription>El dinero que dejas para dar cambio.</DialogDescription>
        </DialogHeader>
        {open && terminal ? (
          <OpenShiftForm terminal={terminal} onClose={() => onOpenChange(false)} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function OpenShiftForm({ terminal, onClose }: { terminal: PosTerminalItem; onClose: () => void }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [amount, setAmount] = useState<CashAmount>({
    totalCents: terminal.suggestedFloatCents || null,
    counts: null,
  });
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await openCashSessionAction({
        terminalConfigId: terminal.id,
        openingCashCents: amount.totalCents ?? 0,
        openingNotes: notes.trim(),
        denominationCounts: amount.counts ?? undefined,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success("Caja abierta");
      onClose();
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
      <CashAmountField
        label="¿Con cuánto dinero empiezas?"
        hint={
          terminal.suggestedFloatCents > 0
            ? `La última vez se contaron ${formatCentsToMxn(terminal.suggestedFloatCents)}.`
            : "Si empiezas sin dinero, déjalo vacío."
        }
        value={amount}
        disabled={isPending}
        onChange={setAmount}
      />
      <MoreOptions title="Agregar una nota" hint="Opcional">
        <FormField label={copy.notes} htmlFor="opening-notes">
          <Textarea
            id="opening-notes"
            rows={2}
            value={notes}
            disabled={isPending}
            onChange={(event) => setNotes(event.target.value)}
          />
        </FormField>
      </MoreOptions>
      <FormError message={error} />
      <DialogFooter>
        <Button type="button" variant="ghost" disabled={isPending} onClick={onClose}>
          {esMxMessages.common.cancel}
        </Button>
        <Button type="submit" variant="primary" loading={isPending}>
          {copy.confirmOpen}
        </Button>
      </DialogFooter>
    </form>
  );
}
