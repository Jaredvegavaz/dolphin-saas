"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  QuantityStepper,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from "@dolphin/ui";
import { openOrCreateOrderAction } from "@/actions/pos-orders";
import { mergeTablesAction, transferTableOrderAction } from "@/actions/pos-table-transfer";
import type { FloorPlanTableDto } from "./types";

export function OpenTableDialog({
  table,
  onClose,
}: {
  table: FloorPlanTableDto | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const [guestCount, setGuestCount] = useState(2);
  const [opening, setOpening] = useState(false);

  async function handleOpenTable() {
    if (!table) return;
    setOpening(true);
    try {
      const res = await openOrCreateOrderAction({
        serviceType: "DINE_IN",
        tableId: table.id,
        guestCount,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      onClose();
      router.push(`/app/mesas/${table.id}`);
    } finally {
      setOpening(false);
    }
  }

  return (
    <Dialog open={table !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Abrir {table?.name}</DialogTitle>
          <DialogDescription>
            Indica el número de comensales para iniciar la comanda en mesa.
          </DialogDescription>
        </DialogHeader>
        <div className="mt-4 flex flex-col items-center gap-3 py-2">
          <span className="text-sm font-medium text-[var(--ink-secondary)]">
            Comensales (capacidad {table?.seats ?? 4})
          </span>
          <QuantityStepper
            value={guestCount}
            min={1}
            max={40}
            onValueChange={setGuestCount}
          />
        </div>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="button" variant="primary" loading={opening} onClick={handleOpenTable}>
            Abrir mesa
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function MergeOrTransferDialog({
  mode,
  sourceTable,
  tables,
  onClose,
}: {
  mode: "merge" | "transfer" | null;
  sourceTable: FloorPlanTableDto | null;
  tables: FloorPlanTableDto[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [targetTableId, setTargetTableId] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const candidates = tables.filter((t) => {
    if (!sourceTable || t.id === sourceTable.id) return false;
    if (t.parentTableId !== null) return false;
    if (mode === "transfer") return t.status === "FREE";
    return true;
  });

  async function handleConfirm() {
    if (!sourceTable || !targetTableId) return;
    setSubmitting(true);
    try {
      if (mode === "merge") {
        const res = await mergeTablesAction({
          childTableId: sourceTable.id,
          parentTableId: targetTableId,
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        toast.success(`${sourceTable.name} unida correctamente`);
      } else if (mode === "transfer" && sourceTable.activeOrderId) {
        const res = await transferTableOrderAction({
          orderId: sourceTable.activeOrderId,
          targetTableId,
        });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        toast.success("Orden transferida de mesa");
      }
      setTargetTableId("");
      onClose();
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={mode !== null && sourceTable !== null}
      onOpenChange={(o) => {
        if (!o) {
          setTargetTableId("");
          onClose();
        }
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {mode === "merge"
              ? `Unir ${sourceTable?.name ?? "mesa"} con mesa principal`
              : `Transferir orden de ${sourceTable?.name ?? "mesa"}`}
          </DialogTitle>
          <DialogDescription>
            {mode === "merge"
              ? "La mesa secundaria quedará acoplada a la mesa principal elegida."
              : "Mueve todos los platillos y comandas a otra mesa libre."}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4">
          <FormField label={mode === "merge" ? "Mesa principal" : "Mesa destino libre"}>
            <Select value={targetTableId} onValueChange={setTargetTableId}>
              <SelectTrigger>
                <SelectValue placeholder="Selecciona una mesa" />
              </SelectTrigger>
              <SelectContent>
                {candidates.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name} ({t.seats} sillas)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          {candidates.length === 0 ? (
            <p className="mt-2 text-xs text-[var(--status-danger)]">
              No hay mesas disponibles para esta acción.
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={!targetTableId}
            loading={submitting}
            onClick={handleConfirm}
          >
            Confirmar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
