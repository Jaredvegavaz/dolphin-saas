"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { CustomerVisitSource } from "@dolphin/db";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
} from "@dolphin/i18n";
import {
  Button,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Skeleton,
} from "@dolphin/ui";
import { getCustomerDetailAction } from "@/actions/crm-queries";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { esMxMessages } from "@/lib/i18n";
import { formatPhone } from "@/lib/phone";
import { CustomerPointsPanel } from "./CustomerPointsPanel";
import type { CustomerDetailDto, CustomerRowDto } from "./types";

interface CustomerDetailDrawerProps {
  customerId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canEditCustomers: boolean;
  canAdjustPoints: boolean;
  onEditCustomer: (customer: CustomerRowDto) => void;
  onCustomerUpdated: (customer: CustomerRowDto) => void;
}

const VISIT_SOURCE_LABELS: Record<CustomerVisitSource, string> = {
  POS_DINE_IN: "Comedor",
  POS_TAKEOUT: "Para llevar",
  STOREFRONT_PICKUP: "Pedido en línea, recogió",
  STOREFRONT_DELIVERY: "Pedido en línea, a domicilio",
  QR_TABLE: "QR de su mesa",
};

export function CustomerDetailDrawer({
  customerId,
  open,
  onOpenChange,
  canEditCustomers,
  canAdjustPoints,
  onEditCustomer,
  onCustomerUpdated,
}: CustomerDetailDrawerProps) {
  const router = useRouter();
  const [fetchState, setFetchState] = useState<{
    customerId: string | null;
    detail: CustomerDetailDto | null;
    error: string | null;
  }>({ customerId: null, detail: null, error: null });

  useEffect(() => {
    if (!open || !customerId) return;
    let cancelled = false;

    void getCustomerDetailAction(customerId).then((res) => {
      if (cancelled) return;
      setFetchState(
        res.ok
          ? { customerId, detail: res.data, error: null }
          : { customerId, detail: null, error: res.error },
      );
    });

    return () => {
      cancelled = true;
    };
  }, [customerId, open]);

  const isCurrent = fetchState.customerId === customerId;
  const loading = open && Boolean(customerId) && !isCurrent;
  const detail = isCurrent ? fetchState.detail : null;
  const errorMsg = isCurrent ? fetchState.error : null;
  const customer = detail?.customer ?? null;
  const facts = customer
    ? [
        customer.tags.join(", "),
        customer.birthdayIso
          ? `Cumple años el ${formatDate(customer.birthdayIso, { timeZone: "UTC", day: "numeric", month: "long" })}`
          : "",
        customer.marketingOptIn ? "Acepta recibir promociones" : "",
      ].filter((fact) => fact !== "")
    : [];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="max-w-xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{customer ? customer.fullName : "Cliente"}</SheetTitle>
          <SheetDescription>
            {customer
              ? [formatPhone(customer.phoneE164), customer.email].filter(Boolean).join(" · ") ||
                "Sin teléfono ni correo"
              : "Buscando sus datos"}
          </SheetDescription>
        </SheetHeader>

        {loading ? (
          <div className="mt-4 flex flex-col gap-3">
            <Skeleton className="h-20 w-full" rounded="card" />
            <Skeleton className="h-44 w-full" rounded="card" />
          </div>
        ) : errorMsg ? (
          <p role="alert" className="mt-4 text-sm text-[var(--status-danger)]">
            {errorMsg}
          </p>
        ) : customer && detail ? (
          <div className="mt-4 flex flex-col gap-5 pb-6">
            <dl className="grid grid-cols-3 gap-3">
              <Figure label="Puntos" value={formatNumber(customer.pointsBalance)} />
              <Figure label="Visitas" value={formatNumber(customer.totalVisits)} />
              <Figure label="Ha gastado" value={formatCurrency(customer.totalSpendCents)} />
            </dl>

            {customer.notes || facts.length > 0 ? (
              <div className="flex flex-col gap-1 text-sm text-[var(--ink-secondary)]">
                {customer.notes ? (
                  <p className="text-[var(--ink-primary)]">{customer.notes}</p>
                ) : null}
                {facts.map((fact) => (
                  <p key={fact}>{fact}</p>
                ))}
              </div>
            ) : null}

            {canEditCustomers ? (
              <Button
                type="button"
                variant="brand"
                size="sm"
                className="self-start"
                onClick={() => onEditCustomer(customer)}
              >
                {esMxMessages.crm.editCustomer}
              </Button>
            ) : null}

            <section className="flex flex-col gap-1" aria-labelledby="customer-visits">
              <h3
                id="customer-visits"
                className="text-base font-semibold text-[var(--ink-primary)]"
              >
                Visitas
              </h3>
              {detail.visits.length === 0 ? (
                <p className="text-sm text-[var(--ink-secondary)]">
                  Todavía no tiene. Se anotan solas al cobrarle.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)]">
                  {detail.visits.map((visit) => (
                    <HistoryRow
                      key={visit.id}
                      title={formatDateTime(visit.visitedAtIso)}
                      detail={[
                        VISIT_SOURCE_LABELS[visit.source],
                        visit.locationName,
                        visit.pointsEarned > 0 ? `ganó ${visit.pointsEarned} puntos` : null,
                        visit.pointsRedeemed > 0 ? `usó ${visit.pointsRedeemed} puntos` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                      value={formatCurrency(visit.spentCents)}
                    />
                  ))}
                </ul>
              )}
            </section>

            <MoreOptions
              title="Puntos"
              hint={
                canAdjustPoints ? "Ver movimientos, sumar o quitar" : "Ver cómo los ganó y los usó"
              }
            >
              {canAdjustPoints ? (
                <CustomerPointsPanel
                  customerId={customer.id}
                  currentBalance={customer.pointsBalance}
                  onAdjusted={({ pointsBalance, entry }) => {
                    const nextCustomer = { ...customer, pointsBalance };
                    setFetchState((prev) =>
                      prev.detail
                        ? {
                            ...prev,
                            detail: {
                              ...prev.detail,
                              customer: nextCustomer,
                              ledgerEntries: [entry, ...prev.detail.ledgerEntries],
                            },
                          }
                        : prev,
                    );
                    onCustomerUpdated(nextCustomer);
                    router.refresh();
                  }}
                />
              ) : null}
              {detail.ledgerEntries.length === 0 ? (
                <p className="text-sm text-[var(--ink-secondary)]">Sin movimientos todavía.</p>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)]">
                  {detail.ledgerEntries.map((entry) => (
                    <HistoryRow
                      key={entry.id}
                      title={entry.reason}
                      detail={`${formatDateTime(entry.createdAtIso)} · ${entry.locationName}`}
                      value={entry.deltaPoints >= 0 ? `+${entry.deltaPoints}` : `${entry.deltaPoints}`}
                    />
                  ))}
                </ul>
              )}
            </MoreOptions>
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-[var(--ink-secondary)]">{label}</dt>
      <dd className="tabular-nums text-xl font-semibold text-[var(--ink-primary)]">{value}</dd>
    </div>
  );
}

function HistoryRow({ title, detail, value }: { title: string; detail: string; value: string }) {
  return (
    <li className="flex items-center justify-between gap-3 py-2.5">
      <span className="flex min-w-0 flex-col">
        <span className="tabular-nums text-sm font-medium text-[var(--ink-primary)]">{title}</span>
        <span className="tabular-nums text-sm text-[var(--ink-secondary)]">{detail}</span>
      </span>
      <span className="tabular-nums text-sm font-semibold text-[var(--ink-primary)]">{value}</span>
    </li>
  );
}
