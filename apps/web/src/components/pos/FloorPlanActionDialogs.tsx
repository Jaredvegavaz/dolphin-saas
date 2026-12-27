"use client";

import { useState } from "react";
import Link from "next/link";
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
import { mergeTablesAction, unmergeTableAction } from "@/actions/pos-table-transfer";
import type { FloorPlanTableDto } from "./types";

export function OpenTableDialog({
  table,
  canMerge,
  onMerge,
  onClose,
}: {
  table: FloorPlanTableDto | null;
  canMerge: boolean;
  onMerge: (table: FloorPlanTableDto) => void;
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
      router.push(`/pos?tableId=${table.id}`);
    } finally {
      setOpening(false);
    }
  }

  return (
    <Dialog open={table !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{table?.name}</DialogTitle>
          <DialogDescription>¿Cuántas personas son?</DialogDescription>
        </DialogHeader>
        <div className="mt-4 flex justify-center py-2">
          <QuantityStepper
            value={guestCount}
            min={1}
            max={40}
            onValueChange={setGuestCount}
          />
        </div>
        <DialogFooter>
          {canMerge ? (
            <Button type="button" variant="ghost" onClick={() => table && onMerge(table)}>
              Unir a otra mesa
            </Button>
          ) : null}
          <Button type="button" variant="primary" loading={opening} onClick={handleOpenTable}>
            Abrir mesa
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Joins a free table to another one, so both share an account. */
export function MergeTableDialog({
  table,
  tables,
  onClose,
}: {
  table: FloorPlanTableDto | null;
  tables: FloorPlanTableDto[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [mainTableId, setMainTableId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const candidates = tables.filter((t) => t.id !== table?.id && t.parentTableId === null);

  function close() {
    setMainTableId("");
    onClose();
  }

  async function handleConfirm() {
    if (!table || !mainTableId) return;
    setSubmitting(true);
    try {
      const res = await mergeTablesAction({ childTableId: table.id, parentTableId: mainTableId });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Mesas unidas");
      close();
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={table !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Unir {table?.name}</DialogTitle>
          <DialogDescription>Las dos mesas van a compartir la misma cuenta.</DialogDescription>
        </DialogHeader>
        <FormField label="¿Con cuál mesa?" className="mt-4">
          <Select value={mainTableId} onValueChange={setMainTableId}>
            <SelectTrigger>
              <SelectValue placeholder="Selecciona una mesa" />
            </SelectTrigger>
            <SelectContent>
              {candidates.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={close}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={!mainTableId}
            loading={submitting}
            onClick={handleConfirm}
          >
            Unir mesas
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** What to do with a table that is joined to another one. */
export function SplitTableDialog({
  table,
  onClose,
}: {
  table: FloorPlanTableDto | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);

  async function handleSplit() {
    if (!table) return;
    setSubmitting(true);
    try {
      const res = await unmergeTableAction({ tableId: table.id });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      onClose();
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={table !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{table?.name}</DialogTitle>
          <DialogDescription>
            Está unida a {table?.parentTableName} y comparten la cuenta.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="glass" loading={submitting} onClick={handleSplit}>
            Separar
          </Button>
          <Button asChild variant="primary">
            <Link href={`/pos?tableId=${table?.parentTableId ?? ""}`}>
              Abrir {table?.parentTableName}
            </Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
