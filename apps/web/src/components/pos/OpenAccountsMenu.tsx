"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  cn,
} from "@dolphin/ui";
import { ListToolbar } from "@/components/screen/ListToolbar";
import { joinFacts } from "@/lib/text";
import { SERVICE_LABELS, getOrderTitleWithFolio } from "./order-title";
import { formatElapsedDuration, formatMxn, type OpenAccountDto } from "./types";

/** With fewer accounts than this, the whole list is visible at a glance. */
const SEARCH_FROM = 6;

export function OpenAccountsMenu({
  orders,
  activeOrderId,
  onNewAccount,
  onChargeWithoutInternet,
}: {
  orders: readonly OpenAccountDto[];
  activeOrderId: string | null;
  onNewAccount: () => void;
  /** Given while there is no internet: an account cannot be opened, only charged. */
  onChargeWithoutInternet?: (account: OpenAccountDto) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const visible = orders.filter((order) =>
    `${getOrderTitleWithFolio(order)} ${order.customerName ?? ""} ${order.orderNumber}`
      .toLowerCase()
      .includes(q),
  );

  return (
    <>
      <Button
        type="button"
        variant="glass"
        className="min-h-12"
        onClick={() => {
          setQuery("");
          setOpen(true);
        }}
      >
        Cuentas abiertas{orders.length > 0 ? ` (${orders.length})` : ""}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>Cuentas abiertas</DialogTitle>
          </DialogHeader>
          <div className="mt-4 flex flex-col gap-3">
            {orders.length >= SEARCH_FROM ? (
              <ListToolbar
                search={{
                  value: query,
                  label: "Buscar cuenta",
                  onChange: setQuery,
                }}
              />
            ) : null}
            {visible.length === 0 ? (
              <p className="py-6 text-center text-sm text-[var(--ink-secondary)]">
                {orders.length === 0
                  ? "No hay cuentas abiertas en este momento."
                  : "Ninguna cuenta coincide con la búsqueda."}
              </p>
            ) : (
              <ul className="flex max-h-[50dvh] flex-col gap-2 overflow-y-auto p-1">
                {visible.map((order) => (
                  <li key={order.id}>
                    <Link
                      href={`/pos?orderId=${order.id}`}
                      aria-current={order.id === activeOrderId ? "true" : undefined}
                      onClick={(event) => {
                        setOpen(false);
                        if (!onChargeWithoutInternet) return;
                        event.preventDefault();
                        onChargeWithoutInternet(order);
                      }}
                      className={cn(
                        "spatial-focus-ring flex min-h-14 items-center justify-between gap-3 rounded-[var(--radius-control)] border px-3 py-2",
                        order.id === activeOrderId
                          ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)]"
                          : "border-[var(--border-subtle)] bg-[var(--surface-input)]",
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-[var(--ink-primary)]">
                          {getOrderTitleWithFolio(order)}
                        </span>
                        <span className="block text-xs text-[var(--ink-secondary)]">
                          {joinFacts([
                            order.customerName && !order.tableName
                              ? SERVICE_LABELS[order.serviceType]
                              : null,
                            `hace ${formatElapsedDuration(order.createdAtIso)}`,
                          ])}
                        </span>
                      </span>
                      <span className="tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
                        {formatMxn(order.pendingCents)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Button
              type="button"
              variant="brand"
              onClick={() => {
                setOpen(false);
                onNewAccount();
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Nueva cuenta
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
