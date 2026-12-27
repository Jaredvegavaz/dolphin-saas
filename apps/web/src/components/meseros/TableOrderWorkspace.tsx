"use client";

import { useState } from "react";
import { ArrowLeft, TriangleAlert } from "lucide-react";
import { Badge, GlassPanel, PillBar, StatusPill, toast } from "@dolphin/ui";
import { fireWaiterCourseAction } from "@/actions/waiter-order-actions";
import { requestWaiterBillAction } from "@/actions/waiter-service-actions";
import {
  voidWaiterOrderAccountAction,
  voidWaiterOrderLineAction,
} from "@/actions/waiter-void-actions";
import type { WaiterPermissionsDto } from "@/components/meseros/types";
import {
  formatMxn,
  type PosCatalogCategoryDto,
  type PosCatalogItemDto,
  type PosOrderDetailDto,
  type PosOrderLineDto,
} from "@/components/pos/types";
import type {
  SubmitWaiterRoundInput,
  WaiterOfflineRoundLineSummary,
} from "@/schemas/waiter";
import { getOrderTitle } from "@/components/pos/order-title";
import { MobileOrderTaker } from "./MobileOrderTaker";
import { TableBillPanel, type PendingOfflineLineView } from "./TableBillPanel";
import { TableVoidDialogs } from "./TableVoidDialogs";

export type { PendingOfflineLineView };

export interface TableOrderWorkspaceProps {
  order: PosOrderDetailDto;
  categories: PosCatalogCategoryDto[];
  items: PosCatalogItemDto[];
  permissions: WaiterPermissionsDto;
  isOnline: boolean;
  pendingOfflineLines: PendingOfflineLineView[];
  onBack: () => void;
  onOrderUpdated: (order: PosOrderDetailDto) => void;
  onOrderVoided: () => Promise<void>;
  onSubmitRound: (
    input: SubmitWaiterRoundInput,
    summaries: WaiterOfflineRoundLineSummary[],
  ) => Promise<boolean>;
}

export function TableOrderWorkspace({
  order,
  categories,
  items,
  permissions,
  isOnline,
  pendingOfflineLines,
  onBack,
  onOrderUpdated,
  onOrderVoided,
  onSubmitRound,
}: TableOrderWorkspaceProps) {
  const [subTab, setSubTab] = useState<"take" | "bill">("take");
  const [firingCourseId, setFiringCourseId] = useState<string | null>(null);
  const [requestingBill, setRequestingBill] = useState(false);
  const [preBillPreview, setPreBillPreview] = useState<string | null>(null);
  const [voidTargetLine, setVoidTargetLine] = useState<PosOrderLineDto | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [voidingLine, setVoidingLine] = useState(false);
  const [voidAccountOpen, setVoidAccountOpen] = useState(false);
  const [voidAccountReason, setVoidAccountReason] = useState("");
  const [voidingAccount, setVoidingAccount] = useState(false);

  const visibleLines = order.lines.filter((l) => !l.comboParentLineId && l.qty > 0);

  async function handleFireCourse(courseId: string) {
    setFiringCourseId(courseId);
    try {
      const res = await fireWaiterCourseAction({ orderId: order.id, courseId });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Tiempo marchado a cocina");
      onOrderUpdated(res.data.order);
    } finally {
      setFiringCourseId(null);
    }
  }

  async function handleRequestBill() {
    setRequestingBill(true);
    try {
      const res = await requestWaiterBillAction({ orderId: order.id });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Pre-cuenta solicitada e impresa en caja");
      onOrderUpdated(res.data.order);
      setPreBillPreview(res.data.receiptText);
    } finally {
      setRequestingBill(false);
    }
  }

  async function handleConfirmLineVoid() {
    if (!voidTargetLine) return;
    setVoidingLine(true);
    try {
      const res = await voidWaiterOrderLineAction({
        orderId: order.id,
        lineId: voidTargetLine.id,
        reason: voidReason.trim() || undefined,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Platillo actualizado en la cuenta");
      setVoidTargetLine(null);
      setVoidReason("");
      onOrderUpdated(res.data.order);
    } finally {
      setVoidingLine(false);
    }
  }

  async function handleConfirmAccountVoid() {
    if (voidAccountReason.trim().length < 3) {
      toast.error("Indica el motivo de la cancelación");
      return;
    }
    setVoidingAccount(true);
    try {
      const res = await voidWaiterOrderAccountAction({
        orderId: order.id,
        reason: voidAccountReason.trim(),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Cuenta anulada correctamente");
      setVoidAccountOpen(false);
      setVoidAccountReason("");
      await onOrderVoided();
    } finally {
      setVoidingAccount(false);
    }
  }

  return (
    <section aria-label="Cuenta de la mesa" className="flex flex-col gap-3">
      <GlassPanel
        plane={2}
        radius="card"
        className="flex items-center justify-between gap-2 border border-[var(--border-subtle)] p-3"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Volver a mesas"
            className="spatial-focus-ring inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--glass-plane-1)] text-[var(--ink-primary)]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="truncate text-base font-semibold text-[var(--ink-primary)]">
                {getOrderTitle(order)}
              </h2>
              {order.billRequested ? <StatusPill variant="warning">Cuenta</StatusPill> : null}
              {order.hasAllergy ? (
                <Badge variant="danger">
                  <TriangleAlert className="h-3 w-3" aria-hidden="true" />
                  <span>Alergia</span>
                </Badge>
              ) : null}
            </div>
            <p className="tabular-nums text-xs text-[var(--ink-secondary)]">
              {order.guestCount === 1 ? "1 persona" : `${order.guestCount} personas`} · #{order.dailyFolio}
            </p>
          </div>
        </div>

        <span className="tabular-nums text-base font-semibold text-[var(--ink-primary)]">
          {formatMxn(order.totalCents)}
        </span>
      </GlassPanel>

      <PillBar
        ariaLabel="Vista de mesa"
        value={subTab}
        onValueChange={(v) => setSubTab(v as "take" | "bill")}
        items={[
          { id: "take", label: "Agregar ronda" },
          {
            id: "bill",
            label: "Cuenta actual",
            count: visibleLines.length + pendingOfflineLines.length,
          },
        ]}
        className="w-full"
      />

      {subTab === "take" ? (
        <MobileOrderTaker
          order={order}
          categories={categories}
          items={items}
          isOnline={isOnline}
          onSubmitRound={onSubmitRound}
        />
      ) : (
        <TableBillPanel
          order={order}
          visibleLines={visibleLines}
          pendingOfflineLines={pendingOfflineLines}
          permissions={permissions}
          firingCourseId={firingCourseId}
          requestingBill={requestingBill}
          onFireCourse={handleFireCourse}
          onVoidLineSelect={setVoidTargetLine}
          onRequestBill={handleRequestBill}
          onOpenVoidAccount={() => setVoidAccountOpen(true)}
        />
      )}

      <TableVoidDialogs
        voidTargetLine={voidTargetLine}
        voidReason={voidReason}
        onVoidReasonChange={setVoidReason}
        voidingLine={voidingLine}
        onCloseLineVoid={() => setVoidTargetLine(null)}
        onConfirmLineVoid={handleConfirmLineVoid}
        voidAccountOpen={voidAccountOpen}
        voidAccountReason={voidAccountReason}
        onVoidAccountReasonChange={setVoidAccountReason}
        voidingAccount={voidingAccount}
        onCloseAccountVoid={() => setVoidAccountOpen(false)}
        onConfirmAccountVoid={handleConfirmAccountVoid}
        preBillPreview={preBillPreview}
        onClosePreBill={() => setPreBillPreview(null)}
      />
    </section>
  );
}
