"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Search, Tag, Trash2 } from "lucide-react";
import {
  formatCurrency,
  formatDate,
  formatNumber,
  formatPercentFromBps,
} from "@dolphin/i18n";
import {
  Badge,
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
  StatusPill,
  Switch,
  toast,
} from "@dolphin/ui";
import {
  deleteLoyaltyCouponAction,
  toggleLoyaltyCouponStatusAction,
} from "@/actions/crm-loyalty";
import { esMxMessages } from "@/lib/i18n";
import { CouponFormDialog } from "./CouponFormDialog";
import type { LoyaltyCouponDto } from "./types";

interface CouponsTabProps {
  coupons: LoyaltyCouponDto[];
  canManageLoyalty: boolean;
  serverNowIso: string;
  onCouponsChange: (next: LoyaltyCouponDto[]) => void;
}

export function CouponsTab({
  coupons,
  canManageLoyalty,
  serverNowIso,
  onCouponsChange,
}: CouponsTabProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<LoyaltyCouponDto | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] = useState<LoyaltyCouponDto | null>(
    null,
  );

  const serverNowMs = useMemo(() => Date.parse(serverNowIso), [serverNowIso]);

  const filteredCoupons = useMemo(() => {
    const q = search.trim().toLowerCase();
    return coupons.filter((c) => {
      if (!showInactive && !c.isActive) return false;
      if (!q) return true;
      return (
        c.code.toLowerCase().includes(q) ||
        (c.description?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [coupons, search, showInactive]);

  const handleSaved = (saved: LoyaltyCouponDto) => {
    const exists = coupons.some((c) => c.id === saved.id);
    if (exists) {
      onCouponsChange(coupons.map((c) => (c.id === saved.id ? saved : c)));
    } else {
      onCouponsChange([saved, ...coupons]);
    }
  };

  const handleToggle = (coupon: LoyaltyCouponDto, nextActive: boolean) => {
    startTransition(async () => {
      const res = await toggleLoyaltyCouponStatusAction({
        id: coupon.id,
        isActive: nextActive,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      handleSaved(res.data);
      toast.success(
        res.data.isActive
          ? `Cupón ${res.data.code} activado`
          : `Cupón ${res.data.code} desactivado`,
      );
      router.refresh();
    });
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    startTransition(async () => {
      const res = await deleteLoyaltyCouponAction(target.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      onCouponsChange(coupons.filter((c) => c.id !== target.id));
      toast.success(`Cupón ${target.code} eliminado`);
      setDeleteTarget(null);
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por código o descripción..."
              aria-label="Buscar cupón"
              className="pl-9"
            />
          </div>

          <Button
            type="button"
            variant={showInactive ? "brand" : "glass"}
            size="sm"
            className="min-h-11"
            onClick={() => setShowInactive((v) => !v)}
          >
            {showInactive ? "Mostrando todos" : "Solo activos"}
          </Button>
        </div>

        {canManageLoyalty ? (
          <Button
            type="button"
            variant="primary"
            className="min-h-11"
            onClick={() => {
              setEditingCoupon(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{esMxMessages.loyalty.coupons.create}</span>
          </Button>
        ) : null}
      </div>

      {filteredCoupons.length === 0 ? (
        <GlassPanel plane={1} radius="card" className="p-4">
          <EmptyState
            icon={<Tag className="h-7 w-7" />}
            title={esMxMessages.loyalty.coupons.empty}
            description="Crea códigos promocionales para pedidos en línea o caja."
          />
        </GlassPanel>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filteredCoupons.map((coupon) => {
            const isExpired =
              coupon.endsAtIso !== null &&
              Date.parse(coupon.endsAtIso) < serverNowMs;
            const isExhausted =
              coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses;

            const statusVariant = !coupon.isActive
              ? ("neutral" as const)
              : isExpired || isExhausted
                ? ("danger" as const)
                : ("available" as const);
            const statusLabel = !coupon.isActive
              ? "Inactivo"
              : isExpired
                ? "Expirado"
                : isExhausted
                  ? "Agotado"
                  : "Activo";

            const discountText =
              coupon.discountType === "PERCENT"
                ? formatPercentFromBps(coupon.discountValue)
                : formatCurrency(coupon.discountValue);

            return (
              <GlassPanel
                key={coupon.id}
                plane={1}
                radius="card"
                className="flex flex-col justify-between gap-3.5 p-4 sm:p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="occupied" size="md">
                        <span className="font-mono font-semibold">
                          {coupon.code}
                        </span>
                      </Badge>
                      <StatusPill variant={statusVariant}>{statusLabel}</StatusPill>
                    </div>
                    {coupon.description ? (
                      <p className="text-sm text-[var(--ink-secondary)]">
                        {coupon.description}
                      </p>
                    ) : null}
                  </div>

                  <div className="text-right">
                    <p className="tabular-nums text-lg font-semibold text-[var(--accent-primary)]">
                      -{discountText}
                    </p>
                    <p className="tabular-nums text-xs text-[var(--ink-muted)]">
                      {coupon.minOrderCents > 0
                        ? `Mín. ${formatCurrency(coupon.minOrderCents)}`
                        : "Sin consumo mínimo"}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
                  <div className="flex flex-wrap items-center gap-2.5 text-xs text-[var(--ink-secondary)]">
                    <span className="tabular-nums">
                      Usos:{" "}
                      {coupon.maxUses !== null
                        ? `${formatNumber(coupon.usedCount)} / ${formatNumber(coupon.maxUses)}`
                        : `${formatNumber(coupon.usedCount)} · ${esMxMessages.loyalty.coupons.unlimitedUses}`}
                    </span>
                    {coupon.endsAtIso ? (
                      <span className="tabular-nums">
                        Vence:{" "}
                        {formatDate(coupon.endsAtIso, { timeZone: "UTC" })}
                      </span>
                    ) : null}
                  </div>

                  {canManageLoyalty ? (
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={coupon.isActive}
                        disabled={isPending}
                        onCheckedChange={(checked) =>
                          handleToggle(coupon, checked)
                        }
                        aria-label={`Activar o desactivar cupón ${coupon.code}`}
                      />

                      <Button
                        type="button"
                        variant="glass"
                        size="sm"
                        className="min-h-11"
                        onClick={() => {
                          setEditingCoupon(coupon);
                          setDialogOpen(true);
                        }}
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                        <span>{esMxMessages.common.edit}</span>
                      </Button>

                      {coupon.usedCount === 0 ? (
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          className="min-h-11"
                          onClick={() => setDeleteTarget(coupon)}
                          aria-label={`Eliminar cupón ${coupon.code}`}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </GlassPanel>
            );
          })}
        </div>
      )}

      <CouponFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        coupon={editingCoupon}
        onSaved={handleSaved}
      />

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Eliminar cupón {deleteTarget?.code}</DialogTitle>
            <DialogDescription>
              Esta acción eliminará el cupón permanentemente porque aún no tiene usos registrados.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="glass"
              className="min-h-11"
              onClick={() => setDeleteTarget(null)}
            >
              {esMxMessages.common.cancel}
            </Button>
            <Button
              type="button"
              variant="danger"
              className="min-h-11"
              disabled={isPending}
              onClick={handleConfirmDelete}
            >
              {esMxMessages.common.delete}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
