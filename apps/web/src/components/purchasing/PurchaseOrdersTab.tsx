"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ClipboardList, Copy, Plus, Printer, Search } from "lucide-react";
import { formatCentsToMxn } from "@dolphin/domain";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  GlassPanel,
  Input,
  PillBar,
  Textarea,
  toast,
  type PillBarItem,
} from "@dolphin/ui";
import {
  cancelPurchaseOrderAction,
  confirmPurchaseOrderAction,
  sendPurchaseOrderAction,
} from "@/actions/purchasing-order-transitions";
import { esMxMessages } from "@/lib/i18n";
import type { FilterablePoState } from "@/schemas/purchasing";
import { CreatePoSheet } from "./CreatePoSheet";
import { PurchaseOrderCard } from "./PurchaseOrderCard";
import { ReceivePoSheet } from "./ReceivePoSheet";
import {
  formatDateMx,
  formatQty,
  type PurchaseOrderDto,
  type PurchasingItemOptionDto,
  type PurchasingUomDto,
  type PurchasingZoneDto,
  type SupplierDto,
} from "./types";

function buildWhatsappSummaryText(
  order: PurchaseOrderDto,
  branchName: string,
): string {
  const linesText = order.lines
    .map(
      (line) =>
        `• ${formatQty(line.orderedQty, line.purchaseUomSymbol)} ${line.itemName} (${formatCentsToMxn(line.unitPriceCents)} c/u = ${formatCentsToMxn(line.lineSubtotalCents)})`,
    )
    .join("\n");
  return [
    `*Orden de Compra ${order.orderNumber}*`,
    `Sucursal: ${branchName}`,
    `Proveedor: ${order.supplierName}`,
    order.expectedAt
      ? `Entrega esperada: ${formatDateMx(order.expectedAt)}`
      : null,
    order.vendorRef ? `Ref. proveedor: ${order.vendorRef}` : null,
    "",
    linesText,
    "",
    `Subtotal: ${formatCentsToMxn(order.subtotalCents)}`,
    order.taxCents > 0 ? `Impuestos: ${formatCentsToMxn(order.taxCents)}` : null,
    `*Total: ${formatCentsToMxn(order.totalCents)}*`,
    order.notes ? `Notas: ${order.notes}` : null,
  ]
    .filter((entry): entry is string => entry !== null)
    .join("\n");
}

interface PurchaseOrdersTabProps {
  orders: PurchaseOrderDto[];
  suppliers: SupplierDto[];
  items: PurchasingItemOptionDto[];
  uoms: PurchasingUomDto[];
  internalZones: PurchasingZoneDto[];
  branchName: string;
  canManagePurchasing: boolean;
  canReceiveGoods: boolean;
  presetStateFilter: string | null;
  onClearPresetFilter: () => void;
}

export function PurchaseOrdersTab({
  orders,
  suppliers,
  items,
  uoms,
  internalZones,
  branchName,
  canManagePurchasing,
  canReceiveGoods,
  presetStateFilter,
  onClearPresetFilter,
}: PurchaseOrdersTabProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [stateFilter, setStateFilter] = useState<FilterablePoState>(
    () => (presetStateFilter as FilterablePoState) ?? "ALL",
  );
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [createCounter, setCreateCounter] = useState(0);
  const [receivingOrder, setReceivingOrder] = useState<PurchaseOrderDto | null>(
    null,
  );
  const [cancelConfirmOrder, setCancelConfirmOrder] =
    useState<PurchaseOrderDto | null>(null);
  const [summaryOrder, setSummaryOrder] = useState<PurchaseOrderDto | null>(
    null,
  );

  const effectiveFilter =
    (presetStateFilter as FilterablePoState | null) ?? stateFilter;

  const counts = useMemo(() => {
    const map: Record<FilterablePoState, number> = {
      ALL: orders.length,
      DRAFT: 0,
      SENT: 0,
      CONFIRMED: 0,
      PARTIAL: 0,
      RECEIVED: 0,
      CANCELLED: 0,
    };
    for (const po of orders) {
      if (po.state in map) {
        map[po.state as FilterablePoState] += 1;
      }
    }
    return map;
  }, [orders]);

  const filterItems: PillBarItem[] = [
    { id: "ALL", label: "Todas", count: counts.ALL },
    {
      id: "DRAFT",
      label: esMxMessages.purchasing.states.draft,
      count: counts.DRAFT,
    },
    {
      id: "SENT",
      label: esMxMessages.purchasing.states.sent,
      count: counts.SENT,
    },
    {
      id: "CONFIRMED",
      label: esMxMessages.purchasing.states.confirmed,
      count: counts.CONFIRMED,
    },
    {
      id: "PARTIAL",
      label: esMxMessages.purchasing.states.partial,
      count: counts.PARTIAL,
    },
    {
      id: "RECEIVED",
      label: esMxMessages.purchasing.states.received,
      count: counts.RECEIVED,
    },
    {
      id: "CANCELLED",
      label: esMxMessages.purchasing.states.cancelled,
      count: counts.CANCELLED,
    },
  ];

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((po) => {
      if (effectiveFilter !== "ALL" && po.state !== effectiveFilter) return false;
      if (!q) return true;
      return (
        po.orderNumber.toLowerCase().includes(q) ||
        po.supplierName.toLowerCase().includes(q) ||
        (po.vendorRef?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [effectiveFilter, orders, search]);

  const copySummary = async (order: PurchaseOrderDto) => {
    const text = buildWhatsappSummaryText(order, branchName);
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`Resumen de ${order.orderNumber} copiado para WhatsApp`);
    } catch {
      setSummaryOrder(order);
    }
  };

  const handleSend = (order: PurchaseOrderDto) => {
    startTransition(async () => {
      const res = await sendPurchaseOrderAction({ purchaseOrderId: order.id });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      await copySummary(order);
      setSummaryOrder(order);
      router.refresh();
    });
  };

  const handleConfirm = (order: PurchaseOrderDto) => {
    startTransition(async () => {
      const res = await confirmPurchaseOrderAction({
        purchaseOrderId: order.id,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        `Orden ${order.orderNumber} confirmada; tránsito actualizado`,
      );
      router.refresh();
    });
  };

  const handleCancelConfirmed = () => {
    if (!cancelConfirmOrder) return;
    const target = cancelConfirmOrder;
    startTransition(async () => {
      const res = await cancelPurchaseOrderAction({
        purchaseOrderId: target.id,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Orden ${target.orderNumber} cancelada`);
      setCancelConfirmOrder(null);
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PillBar
          items={filterItems}
          value={effectiveFilter}
          onValueChange={(next) => {
            onClearPresetFilter();
            setStateFilter(next as FilterablePoState);
          }}
          ariaLabel="Filtrar órdenes por estado"
        />

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar folio o proveedor..."
              className="pl-9"
              aria-label="Buscar orden de compra"
            />
          </div>

          {canManagePurchasing ? (
            <Button
              variant="primary"
              onClick={() => {
                setCreateCounter((c) => c + 1);
                setCreateOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{esMxMessages.purchasing.orders.new}</span>
            </Button>
          ) : null}
        </div>
      </div>

      {filteredOrders.length === 0 ? (
        <GlassPanel plane={1} radius="card" className="p-4">
          <EmptyState
            icon={<ClipboardList className="h-7 w-7" />}
            title={esMxMessages.purchasing.orders.empty}
            description="Genera órdenes desde 'Qué comprar hoy' o crea una orden manual para un proveedor."
          />
        </GlassPanel>
      ) : (
        <div className="flex flex-col gap-3">
          {filteredOrders.map((po) => (
            <PurchaseOrderCard
              key={po.id}
              po={po}
              canManagePurchasing={canManagePurchasing}
              canReceiveGoods={canReceiveGoods}
              isPending={isPending}
              onShowSummary={setSummaryOrder}
              onSend={handleSend}
              onConfirm={handleConfirm}
              onReceive={setReceivingOrder}
              onRequestCancel={setCancelConfirmOrder}
            />
          ))}
        </div>
      )}

      <CreatePoSheet
        key={createCounter}
        open={createOpen}
        onOpenChange={setCreateOpen}
        suppliers={suppliers}
        items={items}
        uoms={uoms}
      />

      <ReceivePoSheet
        key={receivingOrder?.id ?? "closed"}
        order={receivingOrder}
        internalZones={internalZones}
        onClose={() => setReceivingOrder(null)}
      />

      <Dialog
        open={Boolean(cancelConfirmOrder)}
        onOpenChange={(next) => !next && setCancelConfirmOrder(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Cancelar {cancelConfirmOrder?.orderNumber}
            </DialogTitle>
            <DialogDescription>
              ¿Confirmas cancelar esta orden con{" "}
              {cancelConfirmOrder?.supplierName}? Si estaba confirmada o
              parcial, las cantidades pendientes en tránsito se liberarán.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-4">
            <Button
              variant="ghost"
              onClick={() => setCancelConfirmOrder(null)}
            >
              Volver
            </Button>
            <Button
              variant="danger"
              loading={isPending}
              onClick={handleCancelConfirmed}
            >
              Confirmar cancelación
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(summaryOrder)}
        onOpenChange={(next) => !next && setSummaryOrder(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Resumen para proveedor · {summaryOrder?.orderNumber}
            </DialogTitle>
            <DialogDescription>
              Copia este texto para enviarlo por WhatsApp o imprímelo para
              archivo.
            </DialogDescription>
          </DialogHeader>
          {summaryOrder ? (
            <Textarea
              readOnly
              rows={11}
              value={buildWhatsappSummaryText(summaryOrder, branchName)}
              className="mt-3 font-mono text-xs"
            />
          ) : null}
          <DialogFooter className="mt-4">
            <Button variant="glass" onClick={() => window.print()}>
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>Imprimir</span>
            </Button>
            <Button
              variant="primary"
              onClick={() => summaryOrder && copySummary(summaryOrder)}
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
              <span>Copiar texto</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
