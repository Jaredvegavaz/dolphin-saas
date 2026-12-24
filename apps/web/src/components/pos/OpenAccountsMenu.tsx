"use client";

import { useState } from "react";
import Link from "next/link";
import { ClipboardList, Plus } from "lucide-react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  cn,
} from "@dolphin/ui";
import { formatMxn, type PosWorkspaceBootstrap } from "./types";

const SERVICE_LABELS = {
  DINE_IN: "Comer aquí",
  TAKEOUT: "Para llevar",
  DELIVERY: "Domicilio",
} as const;

export function OpenAccountsMenu({
  orders,
  activeOrderId,
}: {
  orders: PosWorkspaceBootstrap["openOrders"];
  activeOrderId: string | null;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button type="button" variant="glass" size="md" onClick={() => setOpen(true)}>
        <ClipboardList className="h-4 w-4" aria-hidden="true" />
        Cuentas abiertas ({orders.length})
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>Cuentas abiertas</DialogTitle>
          </DialogHeader>
          <ul className="flex max-h-[55dvh] flex-col gap-2 overflow-y-auto p-1">
            {orders.map((order) => (
              <li key={order.id}>
                <Link
                  href={`/pos?orderId=${order.id}`}
                  aria-current={order.id === activeOrderId ? "true" : undefined}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "spatial-focus-ring flex min-h-14 items-center justify-between gap-3 rounded-[var(--radius-control)] border px-3 py-2",
                    order.id === activeOrderId
                      ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)]"
                      : "border-[var(--border-subtle)] bg-[var(--surface-input)]",
                  )}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-[var(--ink-primary)]">
                      {order.tableName ?? order.customerName ?? SERVICE_LABELS[order.serviceType]}
                    </span>
                    <span className="block truncate text-xs text-[var(--ink-secondary)]">
                      {SERVICE_LABELS[order.serviceType]} · {order.orderNumber}
                    </span>
                  </span>
                  <span className="tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
                    {formatMxn(order.totalCents)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <Button asChild variant="brand" size="md">
            <Link href="/pos" onClick={() => setOpen(false)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Nueva cuenta
            </Link>
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
