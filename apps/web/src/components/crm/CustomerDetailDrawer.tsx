"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Award,
  Cake,
  CalendarClock,
  History,
  Mail,
  MapPin,
  Pencil,
  Phone,
  ShoppingBag,
} from "lucide-react";
import type { CustomerVisitSource } from "@dolphin/db";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
} from "@dolphin/i18n";
import {
  Avatar,
  AvatarFallback,
  Badge,
  Button,
  EmptyState,
  GlassPanel,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Skeleton,
  StatusPill,
} from "@dolphin/ui";
import { getCustomerDetailAction } from "@/actions/crm-queries";
import { esMxMessages, getInitials } from "@/lib/i18n";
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
  STOREFRONT_PICKUP: "Tienda · Pickup",
  STOREFRONT_DELIVERY: "Tienda · Domicilio",
  QR_TABLE: "QR en mesa",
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

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="max-w-2xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle>
            {customer ? customer.fullName : esMxMessages.crm.actions.viewProfile}
          </SheetTitle>
          <SheetDescription>
            Historial de visitas, movimientos de puntos y preferencias del comensal.
          </SheetDescription>
        </SheetHeader>

        {loading ? (
          <div className="mt-4 flex flex-col gap-3">
            <Skeleton className="h-24 w-full" rounded="card" />
            <Skeleton className="h-20 w-full" rounded="card" />
            <Skeleton className="h-44 w-full" rounded="card" />
          </div>
        ) : errorMsg ? (
          <GlassPanel plane={1} radius="card" className="mt-4 p-4">
            <p className="text-sm text-[var(--status-danger)]">{errorMsg}</p>
          </GlassPanel>
        ) : customer && detail ? (
          <div className="mt-4 flex flex-col gap-4 pb-6">
            <GlassPanel plane={1} radius="card" className="flex flex-col gap-3 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Avatar className="h-12 w-12">
                    <AvatarFallback>
                      {getInitials(customer.fullName)}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                        {customer.fullName}
                      </h2>
                      {customer.loyaltyCardCode ? (
                        <Badge variant="neutral" size="sm">
                          <span className="font-mono">{customer.loyaltyCardCode}</span>
                        </Badge>
                      ) : null}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[var(--ink-secondary)]">
                      {customer.phoneE164 ? (
                        <span className="tabular-nums inline-flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                          {customer.phoneE164}
                        </span>
                      ) : null}
                      {customer.email ? (
                        <span className="inline-flex items-center gap-1">
                          <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                          {customer.email}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                {canEditCustomers ? (
                  <Button
                    type="button"
                    variant="glass"
                    size="sm"
                    className="min-h-11"
                    onClick={() => onEditCustomer(customer)}
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                    <span>{esMxMessages.crm.editCustomer}</span>
                  </Button>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-secondary)]">
                {customer.birthdayIso ? (
                  <Badge variant="neutral" size="sm">
                    <Cake className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {formatDate(customer.birthdayIso, { timeZone: "UTC" })}
                    </span>
                  </Badge>
                ) : null}
                {customer.preferredLocationName ? (
                  <Badge variant="neutral" size="sm">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{customer.preferredLocationName}</span>
                  </Badge>
                ) : null}
                <StatusPill variant={customer.marketingOptIn ? "available" : "neutral"}>
                  {customer.marketingOptIn
                    ? "Acepta promociones"
                    : esMxMessages.crm.fields.marketingOptOut}
                </StatusPill>
              </div>

              {customer.tags.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {customer.tags.map((tag) => (
                    <Badge key={tag} variant="occupied" size="sm">
                      {tag}
                    </Badge>
                  ))}
                </div>
              ) : null}

              {customer.notes ? (
                <p className="rounded-[var(--radius-control)] bg-[var(--surface-subtle)] p-2.5 text-xs text-[var(--ink-secondary)]">
                  {customer.notes}
                </p>
              ) : null}
            </GlassPanel>

            <div className="grid grid-cols-3 gap-2.5">
              <GlassPanel plane={1} radius="card" className="p-3.5">
                <p className="text-xs text-[var(--ink-muted)]">
                  {esMxMessages.crm.fields.pointsBalance}
                </p>
                <p className="tabular-nums mt-1 text-lg font-semibold text-[var(--accent-secondary)]">
                  {formatNumber(customer.pointsBalance)} pts
                </p>
              </GlassPanel>
              <GlassPanel plane={1} radius="card" className="p-3.5">
                <p className="text-xs text-[var(--ink-muted)]">
                  {esMxMessages.crm.fields.visitsCount}
                </p>
                <p className="tabular-nums mt-1 text-lg font-semibold text-[var(--ink-primary)]">
                  {formatNumber(customer.totalVisits)}
                </p>
              </GlassPanel>
              <GlassPanel plane={1} radius="card" className="p-3.5">
                <p className="text-xs text-[var(--ink-muted)]">
                  {esMxMessages.crm.fields.totalSpent}
                </p>
                <p className="tabular-nums mt-1 text-lg font-semibold text-[var(--ink-primary)]">
                  {formatCurrency(customer.totalSpendCents)}
                </p>
              </GlassPanel>
            </div>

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

            <Separator />

            <section className="flex flex-col gap-2.5">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-4 w-4 text-[var(--accent-secondary)]" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                  {esMxMessages.crm.visitHistory.title}
                </h3>
              </div>

              {detail.visits.length === 0 ? (
                <GlassPanel plane={1} radius="card" className="p-3">
                  <EmptyState
                    icon={<CalendarClock className="h-5 w-5" />}
                    title={esMxMessages.crm.visitHistory.empty}
                    description="Las visitas se registran automáticamente al cobrar órdenes o recibir pedidos en línea."
                  />
                </GlassPanel>
              ) : (
                <div className="flex flex-col gap-2">
                  {detail.visits.map((visit) => (
                    <GlassPanel
                      key={visit.id}
                      plane={1}
                      radius="card"
                      className="flex flex-wrap items-center justify-between gap-2 p-3"
                    >
                      <div className="flex flex-col gap-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="neutral" size="sm">
                            {VISIT_SOURCE_LABELS[visit.source]}
                          </Badge>
                          <span className="text-xs font-medium text-[var(--ink-primary)]">
                            {visit.locationName}
                          </span>
                          {visit.orderNumber ? (
                            <span className="tabular-nums font-mono text-xs text-[var(--ink-muted)]">
                              #{visit.orderNumber}
                            </span>
                          ) : null}
                        </div>
                        <span className="tabular-nums text-xs text-[var(--ink-muted)]">
                          {formatDateTime(visit.visitedAtIso)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {visit.pointsEarned > 0 ? (
                          <Badge variant="available" size="sm">
                            <span className="tabular-nums">+{visit.pointsEarned} pts</span>
                          </Badge>
                        ) : null}
                        {visit.pointsRedeemed > 0 ? (
                          <Badge variant="warning" size="sm">
                            <span className="tabular-nums">-{visit.pointsRedeemed} pts</span>
                          </Badge>
                        ) : null}
                        <span className="tabular-nums text-sm font-semibold text-[var(--ink-primary)]">
                          {formatCurrency(visit.spentCents)}
                        </span>
                      </div>
                    </GlassPanel>
                  ))}
                </div>
              )}
            </section>

            <section className="flex flex-col gap-2.5">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-[var(--accent-secondary)]" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                  Movimientos de lealtad
                </h3>
              </div>

              {detail.ledgerEntries.length === 0 ? (
                <GlassPanel plane={1} radius="card" className="p-3">
                  <EmptyState
                    icon={<Award className="h-5 w-5" />}
                    title="Sin movimientos en el historial"
                    description="Acumulaciones, canjes y ajustes manuales aparecerán en esta línea de tiempo."
                  />
                </GlassPanel>
              ) : (
                <ol className="flex flex-col gap-2 border-l-2 border-[var(--border-subtle)] pl-3.5">
                  {detail.ledgerEntries.map((entry) => {
                    const isPositive = entry.deltaPoints >= 0;
                    return (
                      <li key={entry.id}>
                        <GlassPanel
                          plane={1}
                          radius="card"
                          className="flex flex-wrap items-center justify-between gap-2 p-3"
                        >
                          <div className="flex flex-col gap-0.5">
                            <span className="text-sm font-medium text-[var(--ink-primary)]">
                              {entry.reason}
                            </span>
                            <span className="tabular-nums text-xs text-[var(--ink-muted)]">
                              {formatDateTime(entry.createdAtIso)} · {entry.programName} ·{" "}
                              {entry.locationName}
                              {entry.orderNumber ? ` · #${entry.orderNumber}` : ""}
                            </span>
                          </div>
                          <Badge variant={isPositive ? "available" : "danger"} size="sm">
                            <span className="tabular-nums">
                              {isPositive ? `+${entry.deltaPoints}` : entry.deltaPoints} pts
                            </span>
                          </Badge>
                        </GlassPanel>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
