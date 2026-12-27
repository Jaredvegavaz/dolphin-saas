"use client";

import { useState } from "react";
import { Users } from "lucide-react";
import {
  Button,
  GlassPanel,
  QuantityStepper,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  cn,
  toast,
} from "@dolphin/ui";
import { openWaiterTableAction } from "@/actions/waiter-order-actions";
import type { WaiterTableDto } from "@/components/meseros/types";
import type { PosOrderDetailDto } from "@/components/pos/types";

const QUICK_GUEST_PRESETS = [1, 2, 3, 4, 5, 6, 8] as const;

export interface OpenTableSheetProps {
  table: WaiterTableDto | null;
  onClose: () => void;
  onTableOpened: (order: PosOrderDetailDto) => void;
}

export function OpenTableSheet({
  table,
  onClose,
  onTableOpened,
}: OpenTableSheetProps) {
  const [guestCount, setGuestCount] = useState(2);
  const [submitting, setSubmitting] = useState(false);

  if (!table) {
    return <Sheet open={false} onOpenChange={() => undefined} />;
  }

  async function handleConfirm() {
    if (!table) return;
    setSubmitting(true);
    try {
      const clientUuid =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : undefined;
      const res = await openWaiterTableAction({
        tableId: table.id,
        guestCount,
        clientUuid,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`${table.name} abierta para ${guestCount} comensales`);
      onTableOpened(res.data.order);
    } catch {
      toast.error("No pudimos abrir la mesa. Revisa tu conexión.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Sheet
      open={Boolean(table)}
      onOpenChange={(open) => {
        if (!open) {
          setGuestCount(2);
          onClose();
        }
      }}
    >
      <SheetContent side="bottom" className="mx-auto max-w-lg gap-5 pb-8">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-[var(--accent-secondary)]" aria-hidden="true" />
            <span>Abrir {table.name}</span>
          </SheetTitle>
          <SheetDescription>
            Capacidad sugerida: {table.seats} lugares. Selecciona cuántos comensales se sientan.
          </SheetDescription>
        </SheetHeader>

        <GlassPanel plane={1} radius="card" className="flex flex-col gap-4 p-4">
          <div className="flex flex-wrap gap-2">
            {QUICK_GUEST_PRESETS.map((preset) => {
              const selected = guestCount === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setGuestCount(preset)}
                  className={cn(
                    "spatial-focus-ring tabular-nums inline-flex min-h-12 min-w-12 flex-1 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border px-3 text-base font-semibold transition-[transform,background-color,border-color] duration-150 ease-[var(--ease-out)] active:scale-[0.96] motion-reduce:transition-none",
                    selected
                      ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary)] text-[var(--accent-secondary-foreground)] shadow-[var(--elevation-1)]"
                      : "border-[var(--border-subtle)] bg-[var(--glass-plane-2)] text-[var(--ink-primary)]",
                  )}
                >
                  {preset}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-sm font-medium text-[var(--ink-secondary)]">
              Número exacto de personas
            </span>
            <QuantityStepper
              value={guestCount}
              min={1}
              max={50}
              onValueChange={setGuestCount}
              ariaLabel="Número de comensales"
            />
          </div>
        </GlassPanel>

        <SheetFooter className="flex-row gap-2 pt-0">
          <Button
            type="button"
            variant="glass"
            onClick={onClose}
            className="min-h-12 flex-1"
            disabled={submitting}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="primary"
            loading={submitting}
            onClick={handleConfirm}
            className="min-h-12 flex-[2]"
          >
            Abrir mesa y tomar pedido
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
