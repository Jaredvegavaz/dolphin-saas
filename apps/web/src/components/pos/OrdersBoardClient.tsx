"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatDateInTimezone } from "@dolphin/domain";
import { ClipboardList, Plus, TriangleAlert } from "lucide-react";
import {
  Badge,
  EmptyState,
  GlassPanel,
  PillBar,
  StatusPill,
  toast,
  type BadgeProps,
} from "@dolphin/ui";
import { fetchOrderDetailAction } from "@/actions/pos-refunds";
import { ListToolbar } from "@/components/screen/ListToolbar";
import { RowButton, RowList } from "@/components/screen/RowList";
import { ScreenHeader } from "@/components/screen/ScreenHeader";
import { OrderDetailDrawer } from "./OrderDetailDrawer";
import { SERVICE_LABELS, getOrderTitleWithFolio } from "./order-title";
import {
  formatElapsedDuration,
  formatMxn,
  type OrderDetailDrawerDto,
  type OrdersBoardBootstrap,
  type OrdersBoardRowDto,
} from "./types";

type BoardTab = "ACTIVE" | "PAID_TODAY" | "REFUNDS_CANCELLED";
type ServiceFilter = "ALL" | OrdersBoardRowDto["serviceType"];

const GRID = "md:grid-cols-[minmax(0,1fr)_9rem_7rem_8rem_1rem]";

function isPaid(row: OrdersBoardRowDto): boolean {
  return row.state === "PAID" || row.state === "POSTED";
}

function matchesTab(row: OrdersBoardRowDto, tab: BoardTab): boolean {
  if (tab === "ACTIVE") return row.state === "DRAFT";
  if (tab === "PAID_TODAY") return !row.isRefund && isPaid(row);
  return row.isRefund || row.state === "CANCELLED";
}

function matchesQuery(row: OrdersBoardRowDto, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    row.orderNumber.toLowerCase().includes(q) ||
    row.ticketCode.toLowerCase().includes(q) ||
    `#${row.dailyFolio}`.includes(q) ||
    (row.tableName ?? "").toLowerCase().includes(q) ||
    (row.customerName ?? "").toLowerCase().includes(q)
  );
}

/** What sets an order apart. An open or paid account needs no label: its tab already says it. */
function getStatus(
  row: OrdersBoardRowDto,
  isSearching: boolean,
): { label: string; variant: BadgeProps["variant"] } | null {
  if (row.isRefund) return { label: "Devolución", variant: "danger" };
  if (row.state === "CANCELLED") return { label: "Cancelada", variant: "neutral" };
  if (isPaid(row)) return isSearching ? { label: "Cobrada", variant: "available" } : null;
  if (row.billRequested) return { label: "Pidió la cuenta", variant: "warning" };
  return isSearching ? { label: "Abierta", variant: "occupied" } : null;
}

export function OrdersBoardClient({ data }: { data: OrdersBoardBootstrap }) {
  const router = useRouter();
  const [tab, setTab] = useState<BoardTab>("ACTIVE");
  const [serviceFilter, setServiceFilter] = useState<ServiceFilter>("ALL");
  const [query, setQuery] = useState("");
  const [drawerDetail, setDrawerDetail] = useState<OrderDetailDrawerDto | null>(null);
  const [loadingOrderId, setLoadingOrderId] = useState<string | null>(null);

  // Whoever types a table or a folio wants that order, wherever it is.
  const isSearching = query.trim().length > 0;
  const visibleOrders = data.orders.filter(
    (row) =>
      (isSearching || matchesTab(row, tab)) &&
      (serviceFilter === "ALL" || row.serviceType === serviceFilter) &&
      matchesQuery(row, query),
  );
  const activeCount = data.orders.filter((row) => matchesTab(row, "ACTIVE")).length;
  const isFiltered = isSearching || serviceFilter !== "ALL";

  async function openOrder(row: OrdersBoardRowDto) {
    if (loadingOrderId) return;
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
    <>
      <GlassPanel plane={2} radius="window" className="flex flex-col gap-4 p-4 sm:p-6">
        <ScreenHeader
          title="Pedidos"
          primary={{
            label: "Nueva cuenta",
            icon: <Plus className="h-4 w-4" aria-hidden="true" />,
            onSelect: () => router.push("/pos"),
          }}
        />

        <PillBar
          ariaLabel="Estado de los pedidos"
          className="self-start"
          value={isSearching ? "" : tab}
          onValueChange={(value) => {
            setTab(value as BoardTab);
            setQuery("");
          }}
          items={[
            { id: "ACTIVE", label: "Abiertos", count: activeCount || undefined },
            { id: "PAID_TODAY", label: "Cobrados hoy" },
            { id: "REFUNDS_CANCELLED", label: "Cancelados" },
          ]}
        />

        <ListToolbar
          itemCount={data.orders.length}
          search={{ value: query, label: "Mesa, cliente o folio", onChange: setQuery }}
          filters={[
            {
              id: "service",
              label: "Servicio",
              value: serviceFilter,
              defaultValue: "ALL",
              options: [
                { value: "ALL", label: "Todos los servicios" },
                { value: "DINE_IN", label: SERVICE_LABELS.DINE_IN },
                { value: "TAKEOUT", label: SERVICE_LABELS.TAKEOUT },
                { value: "DELIVERY", label: SERVICE_LABELS.DELIVERY },
              ],
              onChange: (value) => setServiceFilter(value as ServiceFilter),
            },
          ]}
        />

        {visibleOrders.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-6 w-6" aria-hidden="true" />}
            title={isFiltered ? "Ningún pedido coincide" : "No hay pedidos aquí"}
            description={
              isFiltered
                ? "Prueba con otra mesa, cliente o folio, o quita los filtros."
                : "Los pedidos aparecen en cuanto abres una cuenta."
            }
          />
        ) : (
          <RowList label="Pedidos">
            {visibleOrders.map((row) => {
              const status = getStatus(row, isSearching);
              const moment =
                row.state === "DRAFT"
                  ? formatElapsedDuration(row.createdAtIso)
                  : formatDateInTimezone(row.paidAtIso ?? row.createdAtIso, data.timezone, {
                      timeStyle: "short",
                    });
              const details = [
                row.tableName || row.customerName ? SERVICE_LABELS[row.serviceType] : null,
                row.tableName ? row.customerName : null,
                row.itemCount === 1 ? "1 platillo" : `${row.itemCount} platillos`,
              ].filter(Boolean);
              return (
                <RowButton
                  key={row.id}
                  gridClassName={GRID}
                  title={getOrderTitleWithFolio(row)}
                  subtitle={
                    loadingOrderId === row.id ? (
                      "Abriendo…"
                    ) : (
                      <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                        <span>{details.join(" · ")}</span>
                        <span className="md:hidden" suppressHydrationWarning>
                          · {moment}
                        </span>
                        {row.hasAllergy ? (
                          <Badge variant="warning">
                            <TriangleAlert className="h-3 w-3" aria-hidden="true" />
                            Alergia
                          </Badge>
                        ) : null}
                      </span>
                    )
                  }
                  onOpen={() => void openOrder(row)}
                >
                  <span>
                    {status ? <StatusPill variant={status.variant}>{status.label}</StatusPill> : null}
                  </span>
                  <span
                    suppressHydrationWarning
                    className="tabular-nums hidden text-right text-sm text-[var(--ink-secondary)] md:block"
                  >
                    {moment}
                  </span>
                  <span className="tabular-nums text-right text-sm font-semibold text-[var(--ink-primary)]">
                    {formatMxn(row.totalCents)}
                  </span>
                </RowButton>
              );
            })}
          </RowList>
        )}
      </GlassPanel>

      <OrderDetailDrawer
        detail={drawerDetail}
        paymentMethods={data.paymentMethods}
        permissions={data.permissions}
        timezone={data.timezone}
        onClose={() => setDrawerDetail(null)}
        onRefundCreated={() => router.refresh()}
      />
    </>
  );
}
