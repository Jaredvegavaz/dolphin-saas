"use client";

import { useState } from "react";
import { CheckCircle2, Clock, HandPlatter, TriangleAlert } from "lucide-react";
import {
  Badge,
  Button,
  EmptyState,
  GlassPanel,
  StatusPill,
  toast,
} from "@dolphin/ui";
import { esMxMessages } from "@dolphin/i18n";
import { claimReadyOrderAction } from "@/actions/waiter-service-actions";
import type { WaiterReadyOrderDto } from "@/components/meseros/types";
import { formatWaiterTimer } from "@/schemas/waiter";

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
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold tracking-[-0.015em] text-[var(--ink-primary)]">
            {esMxMessages.waiter.tabs.readyToServe}
          </h2>
          <p className="text-xs text-[var(--ink-secondary)]">
            Comandas terminadas por cocina esperando entrega en mesa
          </p>
        </div>
        <StatusPill variant={readyOrders.length > 0 ? "available" : "neutral"}>
          {readyOrders.length} pendientes
        </StatusPill>
      </div>

      {readyOrders.length === 0 ? (
        <GlassPanel plane={2} radius="card">
          <EmptyState
            icon={<HandPlatter className="h-7 w-7" aria-hidden="true" />}
            title={esMxMessages.waiter.messages.readyEmpty}
            description="Cuando cocina marque un platillo o comanda como lista aparecerá aquí al instante."
          />
        </GlassPanel>
      ) : (
        <div className="flex flex-col gap-3">
          {readyOrders.map((order) => {
            const isClaiming = claimingId === order.id;
            const targetTitle =
              order.tableName ??
              (order.serviceType === "TAKEOUT"
                ? `Para llevar · ${order.ticketCode}`
                : `Domicilio · ${order.ticketCode}`);

            return (
              <GlassPanel
                key={order.id}
                plane={3}
                radius="card"
                className="flex flex-col gap-3 border border-[var(--status-available)] p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-col gap-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-[var(--ink-primary)]">
                        {targetTitle}
                      </h3>
                      <Badge variant="available" dot>
                        Listo
                      </Badge>
                      {order.hasAllergy ? (
                        <Badge variant="danger">
                          <TriangleAlert className="h-3 w-3" aria-hidden="true" />
                          <span>Alergia</span>
                        </Badge>
                      ) : null}
                    </div>
                    <p className="tabular-nums text-xs text-[var(--ink-secondary)]">
                      Ticket {order.ticketCode}
                      {order.operatorName ? ` · Mesero: ${order.operatorName}` : ""}
                    </p>
                  </div>

                  <Badge variant="warning" className="tabular-nums shrink-0">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{formatWaiterTimer(order.readyAtIso, nowMs)}</span>
                  </Badge>
                </div>

                <ul className="flex flex-col gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--glass-plane-1)] p-3">
                  {order.items.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-col gap-0.5 text-sm text-[var(--ink-primary)]"
                    >
                      <div className="flex items-baseline gap-2">
                        <span className="tabular-nums font-semibold text-[var(--accent-secondary)]">
                          {item.qty}×
                        </span>
                        <span className="font-medium">{item.productNameSnapshot}</span>
                      </div>
                      {item.modifiersText ? (
                        <span className="pl-6 text-xs text-[var(--ink-secondary)]">
                          {item.modifiersText}
                        </span>
                      ) : null}
                      {item.kitchenNote ? (
                        <span className="pl-6 text-xs font-medium text-[var(--status-warning)]">
                          Nota: {item.kitchenNote}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>

                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  loading={isClaiming}
                  onClick={() => handleClaim(order)}
                  className="min-h-12 w-full"
                >
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                  <span>Recoger y entregar</span>
                </Button>
              </GlassPanel>
            );
          })}
        </div>
      )}
    </section>
  );
}
