"use client";

import {
  CheckCircle2,
  Copy,
  PackageCheck,
  Send,
  XCircle,
} from "lucide-react";
import type { PurchaseOrderState } from "@dolphin/db";
import { formatCentsToMxn } from "@dolphin/domain";
import { Badge, Button, GlassPanel, StatusPill } from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";
import { formatDateMx, formatDateTimeMx, formatQty, type PurchaseOrderDto } from "./types";

const PO_STATE_META: Record<
  PurchaseOrderState,
  {
    variant: "neutral" | "occupied" | "warning" | "available" | "danger";
    label: string;
  }
> = {
  DRAFT: { variant: "neutral", label: esMxMessages.purchasing.states.draft },
  SENT: { variant: "occupied", label: esMxMessages.purchasing.states.sent },
  CONFIRMED: {
    variant: "warning",
    label: esMxMessages.purchasing.states.confirmed,
  },
  PARTIAL: { variant: "warning", label: esMxMessages.purchasing.states.partial },
  RECEIVED: {
    variant: "available",
    label: esMxMessages.purchasing.states.received,
  },
  BILLED: { variant: "available", label: "Facturada" },
  CANCELLED: {
    variant: "danger",
    label: esMxMessages.purchasing.states.cancelled,
  },
};

interface PurchaseOrderCardProps {
  po: PurchaseOrderDto;
  canManagePurchasing: boolean;
  canReceiveGoods: boolean;
  isPending: boolean;
  onShowSummary: (po: PurchaseOrderDto) => void;
  onSend: (po: PurchaseOrderDto) => void;
  onConfirm: (po: PurchaseOrderDto) => void;
  onReceive: (po: PurchaseOrderDto) => void;
  onRequestCancel: (po: PurchaseOrderDto) => void;
}

export function PurchaseOrderCard({
  po,
  canManagePurchasing,
  canReceiveGoods,
  isPending,
  onShowSummary,
  onSend,
  onConfirm,
  onReceive,
  onRequestCancel,
}: PurchaseOrderCardProps) {
  const meta = PO_STATE_META[po.state];
  const canReceive =
    canReceiveGoods && (po.state === "CONFIRMED" || po.state === "PARTIAL");

  return (
    <GlassPanel
      plane={1}
      radius="card"
      className="flex flex-col gap-3.5 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="tabular-nums text-base font-semibold text-[var(--ink-primary)]">
              {po.orderNumber}
            </span>
            <StatusPill variant={meta.variant} size="sm">
              {meta.label}
            </StatusPill>
            {po.vendorRef ? (
              <Badge variant="neutral" size="sm">
                Ref. {po.vendorRef}
              </Badge>
            ) : null}
          </div>
          <p className="text-sm font-medium text-[var(--ink-primary)]">
            {po.supplierName}
          </p>
          <p className="tabular-nums text-xs text-[var(--ink-secondary)]">
            Creada: {formatDateTimeMx(po.createdAt)} · Entrega:{" "}
            {formatDateMx(po.expectedAt)} · Por {po.createdByName}
          </p>
        </div>

        <div className="text-right">
          <p className="text-xs text-[var(--ink-muted)]">Total OC</p>
          <p className="tabular-nums text-lg font-semibold text-[var(--ink-primary)]">
            {formatCentsToMxn(po.totalCents)}
          </p>
          <p className="tabular-nums text-xs text-[var(--ink-secondary)]">
            {po.lines.length} insumos
          </p>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {po.lines.map((line) => (
          <div
            key={line.id}
            className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--glass-plane-2)] px-3 py-2 text-xs"
          >
            <div className="min-w-0">
              <p className="truncate font-medium text-[var(--ink-primary)]">
                {line.itemName}
              </p>
              <p className="tabular-nums text-[var(--ink-secondary)]">
                Recibido {formatQty(line.receivedQty)} /{" "}
                {formatQty(line.orderedQty, line.purchaseUomSymbol)}
              </p>
            </div>
            <span className="tabular-nums shrink-0 font-semibold text-[var(--ink-primary)]">
              {formatCentsToMxn(line.lineSubtotalCents)}
            </span>
          </div>
        ))}
      </div>

      {po.goodsReceipts.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-secondary)]">
          <span className="font-medium">Recepciones:</span>
          {po.goodsReceipts.map((gr) => (
            <Badge key={gr.id} variant="available" size="sm">
              {gr.receiptNumber} · {gr.destZoneName}
              {gr.deliveryNoteRef ? ` (${gr.deliveryNoteRef})` : ""}
            </Badge>
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
        <Button variant="ghost" size="sm" onClick={() => onShowSummary(po)}>
          <Copy className="h-4 w-4" aria-hidden="true" />
          <span>Resumen / WhatsApp</span>
        </Button>

        {canManagePurchasing && po.state === "DRAFT" ? (
          <Button
            variant="glass"
            size="sm"
            loading={isPending}
            onClick={() => onSend(po)}
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>{esMxMessages.purchasing.orders.sendToSupplier}</span>
          </Button>
        ) : null}

        {canManagePurchasing &&
        (po.state === "DRAFT" || po.state === "SENT") ? (
          <Button
            variant="brand"
            size="sm"
            loading={isPending}
            onClick={() => onConfirm(po)}
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>{esMxMessages.purchasing.orders.confirmOrder}</span>
          </Button>
        ) : null}

        {canReceive ? (
          <Button variant="primary" size="sm" onClick={() => onReceive(po)}>
            <PackageCheck className="h-4 w-4" aria-hidden="true" />
            <span>{esMxMessages.purchasing.orders.receiveGoods}</span>
          </Button>
        ) : null}

        {canManagePurchasing &&
        po.state !== "RECEIVED" &&
        po.state !== "BILLED" &&
        po.state !== "CANCELLED" ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onRequestCancel(po)}
          >
            <XCircle
              className="h-4 w-4 text-[var(--status-danger)]"
              aria-hidden="true"
            />
            <span className="text-[var(--status-danger)]">
              {esMxMessages.purchasing.orders.cancelOrder}
            </span>
          </Button>
        ) : null}
      </div>
    </GlassPanel>
  );
}
