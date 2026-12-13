"use client";

import { useState, type FormEvent } from "react";
import { AlertTriangle } from "lucide-react";
import { formatCurrency } from "@dolphin/i18n";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  GlassPanel,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from "@dolphin/ui";
import { cancelCfdiAction } from "@/actions/finance-cfdi";
import { esMxMessages } from "@/lib/i18n";
import type { CfdiCancelMotiveValue } from "@/schemas/finance";
import type { CfdiDocumentDto } from "./types";

interface CancelCfdiDialogProps {
  cfdi: CfdiDocumentDto | null;
  onOpenChange: (open: boolean) => void;
  onCancelled: (updated: CfdiDocumentDto) => void;
}

const MOTIVE_OPTIONS: Array<{ value: CfdiCancelMotiveValue; label: string }> = [
  { value: "01", label: esMxMessages.cfdi.cancelModal.motives.m01 },
  { value: "02", label: esMxMessages.cfdi.cancelModal.motives.m02 },
  { value: "03", label: esMxMessages.cfdi.cancelModal.motives.m03 },
  { value: "04", label: esMxMessages.cfdi.cancelModal.motives.m04 },
];

function CancelCfdiBody({
  cfdi,
  onCancelled,
  onClose,
}: {
  cfdi: CfdiDocumentDto;
  onCancelled: (updated: CfdiDocumentDto) => void;
  onClose: () => void;
}) {
  const [motive, setMotive] = useState<CfdiCancelMotiveValue>("02");
  const [replacementUuid, setReplacementUuid] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    try {
      const res = await cancelCfdiAction({
        cfdiId: cfdi.id,
        motive,
        replacementUuid: motive === "01" ? replacementUuid || null : null,
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      toast.success(esMxMessages.cfdi.cancelModal.cancelledSuccess);
      onCancelled(res.data);
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-2 flex flex-col gap-4">
      <GlassPanel plane={1} radius="card" className="flex flex-col gap-1 p-3.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-[var(--ink-primary)]">
            {cfdi.serie}-{cfdi.folio} · {cfdi.receiverName}
          </span>
          <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
            {formatCurrency(cfdi.totalCents)}
          </span>
        </div>
        {cfdi.satUuid ? (
          <p className="font-mono text-[var(--ink-muted)]">UUID: {cfdi.satUuid}</p>
        ) : null}
        {cfdi.isGlobalInvoice ? (
          <p className="mt-1 flex items-center gap-1.5 text-[var(--status-warning)]">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Al cancelar esta Factura Global se liberarán sus tickets para volver a facturarse.
          </p>
        ) : null}
      </GlassPanel>

      <FormField label={esMxMessages.cfdi.cancelModal.motiveLabel} required>
        <Select
          value={motive}
          onValueChange={(v) => setMotive(v as CfdiCancelMotiveValue)}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MOTIVE_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>

      {motive === "01" ? (
        <FormField
          label={esMxMessages.cfdi.cancelModal.replacementUuid}
          hint="Obligatorio para el motivo 01 del SAT."
          required
        >
          <Input
            value={replacementUuid}
            onChange={(e) => setReplacementUuid(e.target.value)}
            placeholder="8f4b2a10-6c7d-4e9a-b1f2-1234567890ab"
            className="font-mono text-xs"
            required
          />
        </FormField>
      ) : null}

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
          Cerrar
        </Button>
        <Button type="submit" variant="danger" loading={submitting}>
          {esMxMessages.cfdi.cancelModal.confirmCancel}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function CancelCfdiDialog({
  cfdi,
  onOpenChange,
  onCancelled,
}: CancelCfdiDialogProps) {
  return (
    <Dialog open={cfdi !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{esMxMessages.cfdi.cancelModal.title}</DialogTitle>
          <DialogDescription>
            Selecciona el motivo oficial ante el SAT para solicitar la cancelación del comprobante.
          </DialogDescription>
        </DialogHeader>
        {cfdi ? (
          <CancelCfdiBody
            cfdi={cfdi}
            onCancelled={onCancelled}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
