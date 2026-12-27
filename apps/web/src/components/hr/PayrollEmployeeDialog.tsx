"use client";

import { useState, type FormEvent } from "react";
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
  Input,
  toast,
} from "@dolphin/ui";
import { updateEmployeeHourlyRateAction } from "@/actions/hr-payroll";
import { MoreOptions } from "@/components/screen/MoreOptions";
import type { PayrollPreviewRowDto } from "./types";

export interface FiscalMetaDraft {
  rfc: string;
  curp: string;
  nss: string;
}

const NO_META: FiscalMetaDraft = { rfc: "", curp: "", nss: "" };

/** What one person earns per hour, and the numbers their accountant may ask for. */
export function PayrollEmployeeDialog({
  row,
  meta = NO_META,
  onClose,
  onMetaChange,
  onRateSaved,
}: {
  row: PayrollPreviewRowDto | null;
  meta?: FiscalMetaDraft;
  onClose: () => void;
  onMetaChange: (employeeId: string, meta: FiscalMetaDraft) => void;
  onRateSaved: () => Promise<void>;
}) {
  const [rate, setRate] = useState(() =>
    row && row.hourlyRateCents > 0 ? (row.hourlyRateCents / 100).toFixed(2) : "",
  );
  const [saving, setSaving] = useState(false);
  if (!row) return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!row) return;
    const pesos = Number.parseFloat(rate);
    setSaving(true);
    try {
      const result = await updateEmployeeHourlyRateAction({
        employeeId: row.employeeId,
        hourlyRatePesos: Number.isFinite(pesos) ? pesos : 0,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      await onRateSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  const setField = (field: keyof FiscalMetaDraft, value: string) =>
    onMetaChange(row.employeeId, { ...meta, [field]: value.toUpperCase() });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{row.fullName}</DialogTitle>
          <DialogDescription className="tabular-nums">
            {row.tipsCents > 0
              ? `Le tocan ${formatCurrency(row.grossEstimateCents)} y ${formatCurrency(row.tipsCents)} de propinas.`
              : `Le tocan ${formatCurrency(row.grossEstimateCents)} en estas fechas.`}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          <FormField label="Se le paga por hora ($)" required>
            <Input
              type="number"
              min={0}
              max={50000}
              step="0.01"
              value={rate}
              onChange={(event) => setRate(event.target.value)}
              disabled={saving}
              className="tabular-nums"
            />
          </FormField>

          <MoreOptions title="Datos para el contador" hint="RFC, CURP y número de seguro social">
            <p className="text-sm text-[var(--ink-secondary)]">
              Salen en el archivo que descargues hoy. No se guardan.
            </p>
            <FormField label="RFC">
              <Input
                value={meta.rfc}
                onChange={(event) => setField("rfc", event.target.value)}
                maxLength={13}
                className="uppercase"
              />
            </FormField>
            <FormField label="CURP">
              <Input
                value={meta.curp}
                onChange={(event) => setField("curp", event.target.value)}
                maxLength={18}
                className="uppercase"
              />
            </FormField>
            <FormField label="Número de seguro social">
              <Input
                value={meta.nss}
                onChange={(event) => setField("nss", event.target.value)}
                maxLength={11}
                inputMode="numeric"
              />
            </FormField>
          </MoreOptions>

          <DialogFooter>
            <Button type="button" variant="glass" onClick={onClose} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
