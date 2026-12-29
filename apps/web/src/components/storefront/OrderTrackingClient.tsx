"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  ChefHat,
  Clock,
  MapPin,
  PackageCheck,
  Phone,
  RefreshCw,
  ShoppingBag,
  Truck,
  XCircle,
} from "lucide-react";
import {
  Badge,
  Button,
  GlassPanel,
  Separator,
  StatusPill,
  cn,
} from "@dolphin/ui";
import { getPublicOrderTrackingStatusAction } from "@/actions/storefront-public-actions";
import { formatMxn } from "@/components/pos/types";
import { useActionTransition } from "@/lib/use-action-transition";
import { StorefrontLogo } from "./StorefrontIdentity";
import { StorefrontPage } from "./StorefrontPage";
import type { PublicOrderTrackingDto } from "./types";

const STEPS = [
  {
    key: "PENDING",
    label: "Recibido",
    description: "Recibimos tu pedido y lo estamos turnando a cocina",
  },
  {
    key: "IN_PREP",
    label: "En preparación",
    description: "Nuestros cocineros están preparando tus platillos",
  },
  {
    key: "READY",
    label: "Listo",
    description: "Tu pedido está listo para recoger o salir a entrega",
  },
  {
    key: "DELIVERED",
    label: "Entregado",
    description: "¡Buen provecho! Tu pedido fue entregado",
  },
] as const;

const STEP_INDEX: Record<PublicOrderTrackingDto["kdsStatus"], number> = {
  PENDING: 0,
  IN_PREP: 1,
  READY: 2,
  DELIVERED: 3,
};

function formatTimeMx(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function OrderTrackingClient({
  initialOrder,
  trackingToken,
}: {
  initialOrder: PublicOrderTrackingDto;
  trackingToken: string;
}) {
  const [order, setOrder] = useState<PublicOrderTrackingDto>(initialOrder);
  const [isRefreshing, startRefresh] = useActionTransition();

  const isTerminal =
    order.state === "CANCELLED" || order.kdsStatus === "DELIVERED";

  useEffect(() => {
    if (isTerminal) return;
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      void getPublicOrderTrackingStatusAction(order.slug, trackingToken)
        .then((res) => {
          if (res.ok) setOrder(res.data);
        })
        .catch(() => {
          // The next turn asks again; the customer did nothing that needs an answer.
        });
    };
    const timer = setInterval(refresh, 10_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [isTerminal, order.slug, trackingToken]);

  function handleManualRefresh() {
    startRefresh(async () => {
      const res = await getPublicOrderTrackingStatusAction(
        order.slug,
        trackingToken,
      );
      if (res.ok) {
        setOrder(res.data);
      }
    });
  }

  const activeIdx = STEP_INDEX[order.kdsStatus];
  const activeStep = STEPS[activeIdx] ?? STEPS[0];
  const isCancelled = order.state === "CANCELLED";

  return (
    <StorefrontPage brandColor={order.brandColor} className="py-6 sm:py-10">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4">
        <GlassPanel plane={2} radius="window" className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <StorefrontLogo
                name={order.organizationName}
                logoUrl={order.logoUrl}
                className="h-12 w-12"
              />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
                    Pedido #{order.dailyFolio}
                  </h1>
                  <Badge variant="neutral" size="sm">
                    {order.orderNumber}
                  </Badge>
                </div>
                <p className="text-xs text-[var(--ink-secondary)]">
                  {order.organizationName} · {order.branchName}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <StatusPill
                variant={
                  isCancelled
                    ? "danger"
                    : order.kdsStatus === "READY" ||
                        order.kdsStatus === "DELIVERED"
                      ? "available"
                      : "occupied"
                }
                size="md"
              >
                {isCancelled ? "Cancelado" : activeStep.label}
              </StatusPill>
              <Button
                variant="glass"
                size="sm"
                loading={isRefreshing}
                onClick={handleManualRefresh}
                aria-label="Actualizar estado del pedido"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Actualizar</span>
              </Button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--ink-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              {order.serviceType === "DELIVERY" ? (
                <Truck className="h-4 w-4 text-[var(--accent-secondary)]" aria-hidden="true" />
              ) : (
                <ShoppingBag className="h-4 w-4 text-[var(--accent-secondary)]" aria-hidden="true" />
              )}
              {order.serviceType === "DELIVERY"
                ? "Entrega a domicilio"
                : "Recoger en sucursal"}
            </span>
            <span className="tabular-nums inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-[var(--accent-secondary)]" aria-hidden="true" />
              Tiempo estimado: {order.estimatedMinutes} min
            </span>
            {order.customerName ? (
              <span>A nombre de: {order.customerName}</span>
            ) : null}
          </div>
        </GlassPanel>

        <GlassPanel plane={2} radius="card" className="p-5 sm:p-6">
          {isCancelled ? (
            <div className="flex items-start gap-3 text-[var(--status-danger)]">
              <XCircle className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
              <div>
                <h2 className="text-base font-semibold">Pedido cancelado</h2>
                <p className="mt-1 text-sm text-[var(--ink-secondary)]">
                  Este pedido fue cancelado. Si tienes dudas, comunícate directamente con la sucursal.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              <div>
                <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                  {activeStep.label}
                </h2>
                <p className="mt-0.5 text-sm text-[var(--ink-secondary)]">
                  {activeStep.description}
                </p>
              </div>

              <ol className="grid gap-3 sm:grid-cols-4" aria-label="Progreso del pedido">
                {STEPS.map((step, index) => {
                  const completed = index <= activeIdx;
                  const isCurrent = index === activeIdx;
                  const ts =
                    step.key === "PENDING"
                      ? formatTimeMx(order.createdAtIso)
                      : step.key === "IN_PREP"
                        ? formatTimeMx(order.prepStartedAtIso)
                        : step.key === "READY"
                          ? formatTimeMx(order.readyAtIso)
                          : formatTimeMx(order.deliveredAtIso);
                  return (
                    <li
                      key={step.key}
                      className={cn(
                        "flex flex-col gap-1.5 rounded-[var(--radius-control)] border p-3 transition-[background-color,border-color] duration-150",
                        isCurrent
                          ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)]"
                          : completed
                            ? "border-[var(--status-available)] bg-[var(--status-available-soft)]"
                            : "border-[var(--border-subtle)] bg-[var(--glass-plane-1)] opacity-70",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            "inline-flex h-6 w-6 items-center justify-center rounded-[var(--radius-tag)] text-xs font-semibold",
                            completed
                              ? "bg-[var(--accent-secondary)] text-[var(--accent-secondary-foreground)]"
                              : "bg-[var(--surface-subtle)] text-[var(--ink-muted)]",
                          )}
                        >
                          {completed ? (
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            index + 1
                          )}
                        </span>
                        {ts ? (
                          <span className="tabular-nums text-xs text-[var(--ink-muted)]">
                            {ts}
                          </span>
                        ) : null}
                      </div>
                      <span className="text-xs font-semibold text-[var(--ink-primary)]">
                        {step.label}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </GlassPanel>

        <GlassPanel plane={2} radius="card" className="flex flex-col gap-4 p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <PackageCheck className="h-5 w-5 text-[var(--accent-secondary)]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[var(--ink-primary)]">
              Detalle de tu pedido
            </h2>
          </div>

          <div className="flex flex-col gap-2.5">
            {order.lines.map((line) => (
              <div
                key={line.id}
                className="flex items-start justify-between gap-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium text-[var(--ink-primary)]">
                    <span className="tabular-nums font-semibold">{line.qty}×</span>{" "}
                    {line.productNameSnapshot}
                  </p>
                  {line.modifiersText ? (
                    <p className="text-xs text-[var(--ink-secondary)]">
                      {line.modifiersText}
                    </p>
                  ) : null}
                  {line.customerNote ? (
                    <p className="text-xs italic text-[var(--ink-muted)]">
                      Nota: {line.customerNote}
                    </p>
                  ) : null}
                </div>
                <span className="tabular-nums shrink-0 font-semibold text-[var(--ink-primary)]">
                  {formatMxn(line.subtotalInclCents)}
                </span>
              </div>
            ))}
          </div>

          <Separator />

          <div className="flex flex-col gap-1.5 text-sm">
            <div className="flex justify-between text-[var(--ink-secondary)]">
              <span>Artículos</span>
              <span className="tabular-nums">
                {formatMxn(order.itemsSubtotalCents)}
              </span>
            </div>
            {order.discountCents > 0 ? (
              <div className="flex justify-between text-[var(--status-available)]">
                <span>Descuento aplicado</span>
                <span className="tabular-nums">
                  -{formatMxn(order.discountCents)}
                </span>
              </div>
            ) : null}
            {order.deliveryFeeCents > 0 ? (
              <div className="flex justify-between text-[var(--ink-secondary)]">
                <span>Envío</span>
                <span className="tabular-nums">
                  {formatMxn(order.deliveryFeeCents)}
                </span>
              </div>
            ) : null}
            <div className="flex justify-between pt-1 text-base font-semibold text-[var(--ink-primary)]">
              <span>Total</span>
              <span className="tabular-nums">{formatMxn(order.totalCents)}</span>
            </div>
            <p className="text-right text-xs text-[var(--ink-muted)]">
              <ChefHat className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
              Incluye {formatMxn(order.taxCents)} de impuestos
            </p>
          </div>
        </GlassPanel>

        <GlassPanel
          plane={1}
          radius="card"
          className="flex flex-wrap items-center justify-between gap-3 p-4"
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--ink-secondary)]">
            {order.branchAddress ? (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-[var(--accent-secondary)]" aria-hidden="true" />
                {order.branchAddress}
              </span>
            ) : null}
            {order.branchPhone ? (
              <span className="tabular-nums inline-flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-[var(--accent-secondary)]" aria-hidden="true" />
                {order.branchPhone}
              </span>
            ) : null}
          </div>

          <Button variant="glass" size="sm" asChild>
            <Link href={`/r/${order.slug}`}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Volver al menú</span>
            </Link>
          </Button>
        </GlassPanel>
      </div>
    </StorefrontPage>
  );
}
