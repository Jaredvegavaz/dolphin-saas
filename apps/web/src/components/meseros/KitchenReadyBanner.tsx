"use client";

import { useState } from "react";
import { Check, ConciergeBell, TriangleAlert } from "lucide-react";
import { Button, EmptyState, GlassPanel, toast } from "@dolphin/ui";
import { esMxMessages } from "@dolphin/i18n";
import { claimReadyOrderAction } from "@/actions/waiter-service-actions";
import type { WaiterReadyOrderDto } from "@/components/meseros/types";
import { describeElapsed } from "@/lib/elapsed";

export interface KitchenReadyBannerProps {
  readyOrders: WaiterReadyOrderDto[];
  nowMs: number;
  onOrderClaimed: () => Promise<void>;
}

export function KitchenReadyBanner({
  readyOrders,
  nowMs,
  onOrderClaimed,
}: KitchenReadyBannerProps) {
  const [claimingId, setClaimingId] = useState<string | null>(null);

  async function handleClaim(order: WaiterReadyOrderDto) {
    setClaimingId(order.id);
    try {
      const res = await claimReadyOrderAction({ orderId: order.id });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      const targetLabel = order.tableName ?? `Pedido ${order.ticketCode}`;
      toast.success(`${targetLabel} marcado como recogido y entregado`);
      await onOrderClaimed();
    } catch {
      toast.error("No pudimos confirmar la entrega. Verifica tu conexión.");
    } finally {
      setClaimingId(null);
    }
  }

  return (
    <section aria-label={esMxMessages.waiter.tabs.readyToServe} className="flex flex-col gap-4">
      <header>
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
          Por recoger
        </h1>
        <p className="text-sm text-[var(--ink-muted)]">
          {readyOrders.length === 0
            ? "Nada esperando en cocina"
            : readyOrders.length === 1
              ? "1 pedido esperando en cocina"
              : `${readyOrders.length} pedidos esperando en cocina`}
        </p>
      </header>

      {readyOrders.length === 0 ? (
        <GlassPanel plane={2} radius="card">
          <EmptyState
            icon={<ConciergeBell className="h-7 w-7" aria-hidden="true" />}
            title={esMxMessages.waiter.messages.readyEmpty}
            description="Cuando cocina termine un pedido, aparece aquí."
          />
        </GlassPanel>
      ) : (
        readyOrders.map((order) => (
          <GlassPanel
            key={order.id}
            plane={2}
            radius="card"
            className="flex flex-col gap-4 p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)]">
                  {order.tableName ??
                    `${order.serviceType === "TAKEOUT" ? "Para llevar" : "Domicilio"} ${order.dailyFolio}`}
                </h2>
                {order.operatorName ? (
                  <p className="text-sm text-[var(--ink-muted)]">La pidió {order.operatorName}</p>
                ) : null}
              </div>
              <span className="shrink-0 text-base font-medium tabular-nums text-[var(--ink-primary)]">
                {describeElapsed(order.readyAtIso, nowMs)}
              </span>
            </div>

            {order.hasAllergy ? (
              <p className="flex items-center gap-2 text-sm font-medium text-[var(--status-danger)]">
                <TriangleAlert className="h-5 w-5" aria-hidden="true" />
                Alergia en la mesa
              </p>
            ) : null}

            <ul className="flex flex-col gap-2">
              {order.items.map((item) => (
                <li key={item.id} className="flex gap-3 text-base text-[var(--ink-primary)]">
                  <span className="min-w-5 font-semibold tabular-nums">{item.qty}</span>
                  <span className="flex flex-col">
                    {item.productNameSnapshot}
                    {item.modifiersText || item.kitchenNote ? (
                      <span className="text-sm text-[var(--ink-muted)]">
                        {[item.modifiersText, item.kitchenNote].filter(Boolean).join(", ")}
                      </span>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>

            <Button
              type="button"
              variant="primary"
              size="lg"
              loading={claimingId === order.id}
              onClick={() => void handleClaim(order)}
              className="w-full"
            >
              <Check className="h-5 w-5" aria-hidden="true" />
              Ya la recogí
            </Button>
          </GlassPanel>
        ))
      )}
    </section>
  );
}
