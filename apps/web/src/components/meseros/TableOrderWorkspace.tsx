"use client";

import { useState } from "react";
import { ChevronLeft, Receipt, Search, TriangleAlert, X } from "lucide-react";
import { Button, cn, toast } from "@dolphin/ui";
import { fireWaiterCourseAction } from "@/actions/waiter-order-actions";
import { requestWaiterBillAction } from "@/actions/waiter-service-actions";
import {
  voidWaiterOrderAccountAction,
  voidWaiterOrderLineAction,
} from "@/actions/waiter-void-actions";
import type { WaiterPermissionsDto } from "@/components/meseros/types";
import type {
  PosCatalogCategoryDto,
  PosCatalogItemDto,
  PosOrderDetailDto,
  PosOrderLineDto,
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
  const [view, setView] = useState<"menu" | "bill">("menu");
  const [searchOpen, setSearchOpen] = useState(false);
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
      <header className="flex items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="-ml-2 shrink-0"
          aria-label={view === "bill" ? "Volver al menú" : "Volver a mesas"}
          onClick={() => (view === "bill" ? setView("menu") : onBack())}
        >
          <ChevronLeft className="h-6 w-6" aria-hidden="true" />
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
            {getOrderTitle(order)}
          </h1>
          <p className="truncate text-sm text-[var(--ink-muted)]">
            {[
              order.guestCount === 1 ? "1 persona" : `${order.guestCount} personas`,
              view === "bill" ? `cuenta ${order.dailyFolio}` : null,
              view === "bill" && order.billRequested ? "ya la pidió" : null,
            ]
              .filter(Boolean)
              .join(", ")}
          </p>
        </div>
        {view === "menu" ? (
          <>
            <Button
              type="button"
              variant="glass"
              size="icon"
              aria-label={searchOpen ? "Cerrar búsqueda" : "Buscar platillo"}
              aria-expanded={searchOpen}
              onClick={() => setSearchOpen((open) => !open)}
            >
              {searchOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Search className="h-5 w-5" aria-hidden="true" />
              )}
            </Button>
            <Button type="button" variant="glass" className="px-3" onClick={() => setView("bill")}>
              <Receipt className="h-5 w-5" aria-hidden="true" />
              {`Cuenta (${visibleLines.length + pendingOfflineLines.length})`}
            </Button>
          </>
        ) : null}
      </header>

      {order.hasAllergy ? (
        <p className="flex items-center gap-2 rounded-[var(--radius-card)] bg-[var(--status-danger-soft)] px-4 py-3 text-sm font-medium text-[var(--status-danger)]">
          <TriangleAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
          Alguien en esta mesa tiene alergia
        </p>
      ) : null}

      {/* Stays mounted while the bill is open, so what is written down is not lost. */}
      <div className={cn(view === "bill" && "hidden")}>
        <MobileOrderTaker
          order={order}
          categories={categories}
          items={items}
          isOnline={isOnline}
          searchOpen={searchOpen}
          onSubmitRound={onSubmitRound}
        />
      </div>
      {view === "bill" ? (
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
      ) : null}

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
