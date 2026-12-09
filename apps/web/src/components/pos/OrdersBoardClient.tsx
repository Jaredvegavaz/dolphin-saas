"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChefHat, Clock, Search, Store, TriangleAlert, UtensilsCrossed } from "lucide-react";
import {
  Badge,
  Button,
  EmptyState,
  GlassPanel,
  Input,
  PillBar,
  StatusPill,
  toast,
} from "@dolphin/ui";
import { fetchOrderDetailAction } from "@/actions/pos-refunds";
import { OrderDetailDrawer } from "./OrderDetailDrawer";
import {
  formatElapsedDuration,
  formatMxn,
  type OrderDetailDrawerDto,
  type OrdersBoardBootstrap,
  type OrdersBoardRowDto,
} from "./types";

type BoardStateFilter = "ACTIVE" | "PAID_TODAY" | "REFUNDS_CANCELLED" | "ALL";
type ServiceFilter = "ALL" | "DINE_IN" | "TAKEOUT" | "DELIVERY";

const SERVICE_LABEL = {
  DINE_IN: "Comer aquí",
  TAKEOUT: "Para llevar",
  DELIVERY: "Domicilio",
};

export function OrdersBoardClient({ data }: { data: OrdersBoardBootstrap }) {
  const router = useRouter();
  const [stateFilter, setStateFilter] = useState<BoardStateFilter>("ACTIVE");
  const [serviceFilter, setServiceFilter] = useState<ServiceFilter>("ALL");
  const [query, setQuery] = useState("");
  const [drawerDetail, setDrawerDetail] = useState<OrderDetailDrawerDto | null>(null);
  const [loadingOrderId, setLoadingOrderId] = useState<string | null>(null);

  const filtered = data.orders.filter((row) => {
    if (stateFilter === "ACTIVE" && row.state !== "DRAFT") return false;
    if (
      stateFilter === "PAID_TODAY" &&
      (row.isRefund || (row.state !== "PAID" && row.state !== "POSTED"))
    ) {
      return false;
    }
    if (
      stateFilter === "REFUNDS_CANCELLED" &&
      !row.isRefund &&
      row.state !== "CANCELLED"
    ) {
      return false;
    }
    if (serviceFilter !== "ALL" && row.serviceType !== serviceFilter) return false;

    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      row.orderNumber.toLowerCase().includes(q) ||
      row.ticketCode.toLowerCase().includes(q) ||
      String(row.dailyFolio).includes(q) ||
      (row.tableName ?? "").toLowerCase().includes(q) ||
      (row.customerName ?? "").toLowerCase().includes(q)
    );
  });

  async function handleInspectOrder(row: OrdersBoardRowDto) {
    setLoadingOrderId(row.id);
    try {
      const res = await fetchOrderDetailAction(row.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setDrawerDetail(res.data);
    } finally {
      setLoadingOrderId(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <GlassPanel plane={2} radius="sheet" className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
            Pedidos en vivo y devoluciones · {data.locationName}
          </h1>
          <p className="text-xs text-[var(--ink-secondary)]">
            Supervisa comandas activas, tickets cobrados del día, reimpresión y devoluciones.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="glass" size="sm">
            <Link href="/app/mesas">
              <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
              Ir a mesas
            </Link>
          </Button>
          <Button asChild variant="primary" size="sm">
            <Link href="/pos">
              <Store className="h-4 w-4" aria-hidden="true" />
              Abrir POS
            </Link>
          </Button>
        </div>
      </GlassPanel>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <PillBar
          ariaLabel="Estado de órdenes"
          value={stateFilter}
          onValueChange={(v) => setStateFilter(v as BoardStateFilter)}
          items={[
            {
              id: "ACTIVE",
              label: "Activos",
              count: data.orders.filter((o) => o.state === "DRAFT").length,
            },
            {
              id: "PAID_TODAY",
              label: "Pagados hoy",
              count: data.orders.filter(
                (o) => !o.isRefund && (o.state === "PAID" || o.state === "POSTED"),
              ).length,
            },
            {
              id: "REFUNDS_CANCELLED",
              label: "Cancelados / Devoluciones",
              count: data.orders.filter((o) => o.isRefund || o.state === "CANCELLED").length,
            },
            { id: "ALL", label: "Todos", count: data.orders.length },
          ]}
        />

        <div className="relative min-w-[240px] flex-1 sm:max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
            aria-hidden="true"
          />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Folio, mesa, cliente o código..."
            className="pl-9"
          />
        </div>
      </div>

      <PillBar
        ariaLabel="Filtro por tipo de servicio"
        value={serviceFilter}
        onValueChange={(v) => setServiceFilter(v as ServiceFilter)}
        items={[
          { id: "ALL", label: "Todos los servicios" },
          { id: "DINE_IN", label: "Comer aquí" },
          { id: "TAKEOUT", label: "Para llevar" },
          { id: "DELIVERY", label: "Domicilio" },
        ]}
      />

      {filtered.length === 0 ? (
        <EmptyState
          icon={<ChefHat className="h-6 w-6" aria-hidden="true" />}
          title="No hay pedidos en este filtro"
          description="Abre una orden desde Mesas o desde el POS de mostrador para verla aquí."
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((row) => (
            <GlassPanel
              key={row.id}
              plane={2}
              radius="card"
              className="flex flex-col justify-between gap-3 p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="tabular-nums text-xs font-medium text-[var(--ink-muted)]">
                    Folio #{row.dailyFolio} · {row.ticketCode}
                  </span>
                  <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                    {row.orderNumber}
                  </h2>
                </div>
                <StatusPill
                  variant={
                    row.isRefund
                      ? "danger"
                      : row.state === "PAID" || row.state === "POSTED"
                        ? "available"
                        : row.state === "CANCELLED"
                          ? "neutral"
                          : row.billRequested
                            ? "warning"
                            : "occupied"
                  }
                >
                  {row.isRefund
                    ? "Devolución"
                    : row.state === "PAID" || row.state === "POSTED"
                      ? "Pagada"
                      : row.state === "CANCELLED"
                        ? "Cancelada"
                        : row.billRequested
                          ? "Cuenta"
                          : "Activa"}
                </StatusPill>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <Badge variant="neutral">
                  {row.tableName ? row.tableName : SERVICE_LABEL[row.serviceType]}
                </Badge>
                <Badge variant="neutral">
                  {row.itemCount} art.
                </Badge>
                {row.hasAllergy ? (
                  <Badge variant="warning">
                    <TriangleAlert className="h-3 w-3" aria-hidden="true" />
                    Alergia
                  </Badge>
                ) : null}
                {row.customerName ? (
                  <span className="truncate text-[var(--ink-secondary)]">
                    {row.customerName}
                  </span>
                ) : null}
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                <div className="flex flex-col">
                  <span className="tabular-nums text-lg font-semibold text-[var(--ink-primary)]">
                    {formatMxn(row.totalCents)}
                  </span>
                  <span className="tabular-nums flex items-center gap-1 text-xs text-[var(--ink-muted)]">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {formatElapsedDuration(row.createdAtIso)}
                  </span>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="glass"
                  loading={loadingOrderId === row.id}
                  onClick={() => handleInspectOrder(row)}
                >
                  Ver detalle
                </Button>
              </div>
            </GlassPanel>
          ))}
        </div>
      )}

      <OrderDetailDrawer
        detail={drawerDetail}
        paymentMethods={data.paymentMethods}
        permissions={data.permissions}
        onClose={() => setDrawerDetail(null)}
        onRefundCreated={() => router.refresh()}
      />
    </div>
  );
}
