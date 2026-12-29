"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Tag } from "lucide-react";
import { formatCurrency, formatDate, formatNumber } from "@dolphin/i18n";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  StatusPill,
  toast,
} from "@dolphin/ui";
import { deleteLoyaltyCouponAction } from "@/actions/crm-loyalty";
import { RowButton, RowList } from "@/components/screen/RowList";
import { esMxMessages } from "@/lib/i18n";
import { joinFacts } from "@/lib/text";
import { useActionTransition } from "@/lib/use-action-transition";
import { CouponFormDialog } from "./CouponFormDialog";
import type { LoyaltyCouponDto } from "./types";

function describeCoupon(coupon: LoyaltyCouponDto): string {
  return joinFacts([
    coupon.minOrderCents > 0 ? `desde ${formatCurrency(coupon.minOrderCents)}` : null,
    coupon.maxUses === null
      ? `usado ${formatNumber(coupon.usedCount)} ${coupon.usedCount === 1 ? "vez" : "veces"}`
      : `usado ${formatNumber(coupon.usedCount)} de ${formatNumber(coupon.maxUses)}`,
    coupon.endsAtIso ? `vence ${formatDate(coupon.endsAtIso, { timeZone: "UTC" })}` : null,
  ]);
}

function describeState(coupon: LoyaltyCouponDto, nowMs: number): string {
  if (!coupon.isActive) return "Apagado";
  if (coupon.endsAtIso !== null && Date.parse(coupon.endsAtIso) < nowMs) return "Vencido";
  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) return "Se acabó";
  return "Activo";
}

export function CouponsTab({
  coupons,
  canManageLoyalty,
  serverNowIso,
  creating,
  onCreatingChange,
  onCouponsChange,
}: {
  coupons: LoyaltyCouponDto[];
  canManageLoyalty: boolean;
  serverNowIso: string;
  creating: boolean;
  onCreatingChange: (creating: boolean) => void;
  onCouponsChange: (next: LoyaltyCouponDto[]) => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useActionTransition();
  const [editing, setEditing] = useState<LoyaltyCouponDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LoyaltyCouponDto | null>(null);
  const nowMs = useMemo(() => Date.parse(serverNowIso), [serverNowIso]);

  // What can be used today goes first.
  const sorted = useMemo(
    () => [...coupons].sort((a, b) => Number(b.isActive) - Number(a.isActive)),
    [coupons],
  );

  function handleSaved(saved: LoyaltyCouponDto) {
    const exists = coupons.some((coupon) => coupon.id === saved.id);
    onCouponsChange(
      exists
        ? coupons.map((coupon) => (coupon.id === saved.id ? saved : coupon))
        : [saved, ...coupons],
    );
  }

  function handleDelete(target: LoyaltyCouponDto) {
    startTransition(async () => {
      const result = await deleteLoyaltyCouponAction(target.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      onCouponsChange(coupons.filter((coupon) => coupon.id !== target.id));
      toast.success(`Cupón ${target.code} eliminado`);
      setDeleteTarget(null);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {sorted.length === 0 ? (
        <EmptyState
          icon={<Tag className="h-6 w-6" aria-hidden="true" />}
          title={esMxMessages.loyalty.coupons.empty}
          description="Crea un código de descuento y compártelo con tus clientes."
        />
      ) : (
        <RowList label={esMxMessages.loyalty.coupons.title}>
          {sorted.map((coupon) => {
            const state = describeState(coupon, nowMs);
            return (
              <RowButton
                key={coupon.id}
                gridClassName="md:grid-cols-[minmax(0,1fr)_7rem_7rem_1rem]"
                title={coupon.code}
                subtitle={describeCoupon(coupon)}
                onOpen={() => canManageLoyalty && setEditing(coupon)}
              >
                <span className="tabular-nums text-right text-sm font-semibold text-[var(--ink-primary)]">
                  {coupon.discountType === "PERCENT"
                    ? `${coupon.discountValue / 100}%`
                    : formatCurrency(coupon.discountValue)}
                </span>
                <span>
                  {state === "Activo" ? null : (
                    <StatusPill variant="neutral">{state}</StatusPill>
                  )}
                </span>
              </RowButton>
            );
          })}
        </RowList>
      )}

      <CouponFormDialog
        open={creating || editing !== null}
        onOpenChange={(open) => {
          if (open) return;
          setEditing(null);
          onCreatingChange(false);
        }}
        coupon={editing}
        onSaved={handleSaved}
        // A coupon somebody already used stays in the records.
        onDelete={
          editing?.usedCount === 0
            ? () => {
                setDeleteTarget(editing);
                setEditing(null);
              }
            : null
        }
      />

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>¿Eliminar {deleteTarget?.code}?</DialogTitle>
            <DialogDescription>
              Nadie lo ha usado todavía. Al eliminarlo deja de funcionar.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setDeleteTarget(null)}>
              {esMxMessages.common.cancel}
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={isPending}
              onClick={() => deleteTarget && handleDelete(deleteTarget)}
            >
              {esMxMessages.common.delete}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
