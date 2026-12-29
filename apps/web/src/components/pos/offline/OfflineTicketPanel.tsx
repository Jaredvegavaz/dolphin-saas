"use client";

import { Button, QuantityStepper } from "@dolphin/ui";
import type { ChosenDish, NewDish } from "../ItemCustomizerSheet";
import { formatMxn } from "../types";

/** A dish of an account that only lives on this device. */
export interface DeviceDish extends ChosenDish {
  uuid: string;
  dish: NewDish;
}

export function sumDeviceDishes(dishes: readonly DeviceDish[]): number {
  return dishes.reduce((sum, { unitCents, dish }) => sum + unitCents * dish.qty, 0);
}

/** The account while there is no internet: dishes, total and charge. */
export function OfflineTicketPanel({
  dishes,
  canCharge,
  onQtyChange,
  onDiscard,
  onCheckout,
}: {
  dishes: readonly DeviceDish[];
  canCharge: boolean;
  onQtyChange: (uuid: string, qty: number) => void;
  onDiscard: () => void;
  onCheckout: () => void;
}) {
  const totalCents = sumDeviceDishes(dishes);
  return (
    <section
      aria-label="Cuenta"
      className="flex flex-col gap-3 rounded-[var(--radius-card)] bg-[var(--glass-plane-2)] p-4 shadow-[var(--surface-line)] lg:h-full lg:rounded-none lg:border-l lg:border-[var(--border-subtle)] lg:px-5 lg:shadow-none"
    >
      <header className="shrink-0">
        <h2 className="text-xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)]">
          Venta sin internet
        </h2>
        <p className="text-sm text-[var(--ink-secondary)]">
          {dishes.length > 0
            ? "Avísale a cocina: este pedido no le llega."
            : "Toca un platillo para empezar, o abre Cuentas abiertas para cobrar una."}
        </p>
      </header>
      <ul className="flex flex-col border-t border-[var(--border-subtle)] lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        {dishes.map(({ uuid, name, detail, unitCents, dish }) => (
          <li
            key={uuid}
            className="flex flex-col gap-2 border-b border-[var(--border-subtle)] py-3 text-[var(--ink-primary)]"
          >
            <p className="flex justify-between gap-3 text-base font-medium">
              <span className="min-w-0 break-words">{name}</span>
              <span className="tabular-nums">{formatMxn(unitCents * dish.qty)}</span>
            </p>
            {detail ? <p className="text-sm text-[var(--ink-muted)]">{detail}</p> : null}
            <QuantityStepper
              value={dish.qty}
              min={0}
              max={99}
              onValueChange={(qty) => onQtyChange(uuid, qty)}
            />
          </li>
        ))}
      </ul>
      {dishes.length > 0 ? (
        <footer className="flex shrink-0 flex-col gap-3">
          <p className="flex items-baseline justify-between gap-3 text-[var(--ink-primary)]">
            <span className="text-base font-semibold">Total</span>
            <span className="text-3xl font-semibold tracking-[-0.03em] tabular-nums">
              {formatMxn(totalCents)}
            </span>
          </p>
          <Button type="button" variant="ghost" onClick={onDiscard}>
            Borrar esta cuenta
          </Button>
          <Button
            type="button"
            variant="primary"
            size="lg"
            className="min-h-16 w-full text-lg"
            disabled={!canCharge || totalCents <= 0}
            onClick={onCheckout}
          >
            Cobrar {formatMxn(totalCents)}
          </Button>
        </footer>
      ) : null}
    </section>
  );
}
