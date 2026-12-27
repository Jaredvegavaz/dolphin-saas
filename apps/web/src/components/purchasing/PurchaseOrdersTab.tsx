"use client";

import { useMemo, useState } from "react";
import { ClipboardList } from "lucide-react";
import { formatCentsToMxn } from "@dolphin/domain";
import { EmptyState, StatusPill } from "@dolphin/ui";
import { ListToolbar } from "@/components/screen/ListToolbar";
import { RowButton, RowList } from "@/components/screen/RowList";
import { esMxMessages } from "@/lib/i18n";
import type { FilterablePoState } from "@/schemas/purchasing";
import { PO_STATE_META } from "./po-state";
import { PurchaseOrderSheet } from "./PurchaseOrderSheet";
import { ReceivePoSheet } from "./ReceivePoSheet";
import { type PurchaseOrderDto, type PurchasingZoneDto } from "./types";

const GRID = "md:grid-cols-[minmax(0,1fr)_8rem_8rem_1rem]";
const FILTERABLE_STATES = [
  "DRAFT",
  "SENT",
  "CONFIRMED",
  "PARTIAL",
  "RECEIVED",
  "CANCELLED",
] as const satisfies readonly FilterablePoState[];

const arrivalDate = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long" });

/** The date only matters until everything arrives, and more when it already passed. */
function describeArrival({ expectedAt, state }: PurchaseOrderDto): string | null {
  if (!expectedAt || state === "RECEIVED" || state === "CANCELLED") return null;
  const day = arrivalDate.format(new Date(expectedAt));
  const isLate = Date.parse(expectedAt) + 86_400_000 < Date.now();
  return isLate ? `debía llegar el ${day}` : `llega el ${day}`;
}

interface PurchaseOrdersTabProps {
  orders: PurchaseOrderDto[];
  internalZones: PurchasingZoneDto[];
  branchName: string;
  canManagePurchasing: boolean;
  canReceiveGoods: boolean;
}

export function PurchaseOrdersTab({
  orders,
  internalZones,
  branchName,
  canManagePurchasing,
  canReceiveGoods,
}: PurchaseOrdersTabProps) {
  const [state, setState] = useState<FilterablePoState>("ALL");
  const [search, setSearch] = useState("");
  const [openOrderId, setOpenOrderId] = useState<string | null>(null);
  const [receivingOrder, setReceivingOrder] = useState<PurchaseOrderDto | null>(null);

  const visibleOrders = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return orders.filter(
      (order) =>
        (state === "ALL" || order.state === state) &&
        [order.orderNumber, order.supplierName, order.vendorRef]
          .join(" ")
          .toLowerCase()
          .includes(needle),
    );
  }, [orders, search, state]);

  return (
    <div className="flex flex-col gap-3">
      <ListToolbar
        itemCount={orders.length}
        search={{ value: search, label: "Buscar proveedor o folio", onChange: setSearch }}
        filters={[
          {
            id: "state",
            label: "Estado",
            value: state,
            defaultValue: "ALL",
            options: [
              { value: "ALL", label: "Todos" },
              ...FILTERABLE_STATES.map((value) => ({
                value,
                label: PO_STATE_META[value].label,
                count: orders.filter((order) => order.state === value).length,
              })),
            ],
            onChange: (value) => setState(value as FilterablePoState),
          },
        ]}
      />

      {visibleOrders.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="h-6 w-6" aria-hidden="true" />}
          title="Ningún pedido coincide"
          description="Cambia la búsqueda o quita los filtros."
        />
      ) : (
        <RowList label={esMxMessages.purchasing.orders.title}>
          {visibleOrders.map((order) => {
            const meta = PO_STATE_META[order.state];
            return (
              <RowButton
                key={order.id}
                gridClassName={GRID}
                title={order.supplierName}
                subtitle={
                  <span className="tabular-nums">
                    {[
                      `${order.lines.length} ${order.lines.length === 1 ? "insumo" : "insumos"}`,
                      describeArrival(order),
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                }
                onOpen={() => setOpenOrderId(order.id)}
              >
                <span className="tabular-nums text-right text-sm font-semibold text-[var(--ink-primary)]">
                  {formatCentsToMxn(order.totalCents)}
                </span>
                <span>
                  <StatusPill variant={meta.variant}>{meta.label}</StatusPill>
                </span>
              </RowButton>
            );
          })}
        </RowList>
      )}

      <PurchaseOrderSheet
        order={orders.find((order) => order.id === openOrderId) ?? null}
        branchName={branchName}
        canManagePurchasing={canManagePurchasing}
        canReceiveGoods={canReceiveGoods}
        onClose={() => setOpenOrderId(null)}
        onReceive={(order) => {
          setOpenOrderId(null);
          setReceivingOrder(order);
        }}
      />
      <ReceivePoSheet
        key={receivingOrder?.id ?? "closed"}
        order={receivingOrder}
        internalZones={internalZones}
        onClose={() => setReceivingOrder(null)}
      />
    </div>
  );
}
