"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { CouponDiscountType } from "@dolphin/db";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  toast,
} from "@dolphin/ui";
import { upsertLoyaltyCouponAction } from "@/actions/crm-loyalty";
import { esMxMessages } from "@/lib/i18n";
import {
  formatBpsToPercentInput,
  formatCentsToInput,
  parsePercentToBps,
  parsePesosToCents,
} from "@/schemas/crm";
import type { LoyaltyCouponDto } from "./types";

interface CouponFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  coupon: LoyaltyCouponDto | null;
  onSaved: (coupon: LoyaltyCouponDto) => void;
}

function CouponFormContent({
  coupon,
  onSaved,
  onClose,
}: {
  coupon: LoyaltyCouponDto | null;
  onSaved: (coupon: LoyaltyCouponDto) => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const [code, setCode] = useState(coupon?.code ?? "");
  const [description, setDescription] = useState(coupon?.description ?? "");
  const [discountType, setDiscountType] = useState<CouponDiscountType>(
    coupon?.discountType ?? "PERCENT",
  );
  const [discountInput, setDiscountInput] = useState(() => {
    if (!coupon) return "10";
    return coupon.discountType === "PERCENT"
      ? formatBpsToPercentInput(coupon.discountValue)
      : formatCentsToInput(coupon.discountValue);
  });
  const [minOrderInput, setMinOrderInput] = useState(
    formatCentsToInput(coupon?.minOrderCents ?? 0),
  );
  const [maxUsesInput, setMaxUsesInput] = useState(
    coupon?.maxUses !== null && coupon?.maxUses !== undefined
      ? String(coupon.maxUses)
      : "",
  );
  const [startsAt, setStartsAt] = useState(
    coupon?.startsAtIso ? coupon.startsAtIso.slice(0, 10) : "",
  );
  const [endsAt, setEndsAt] = useState(
    coupon?.endsAtIso ? coupon.endsAtIso.slice(0, 10) : "",
  );
  const [isActive, setIsActive] = useState(coupon?.isActive ?? true);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    const discountValue =
      discountType === "PERCENT"
        ? parsePercentToBps(discountInput)
        : parsePesosToCents(discountInput);

    if (discountValue === null || discountValue <= 0) {
      toast.error(
        discountType === "PERCENT"
          ? "Porcentaje inválido (usa entre 0.01 y 100)"
          : "Monto fijo inválido en MXN",
      );
      return;
    }

    const minOrderCents = parsePesosToCents(minOrderInput);
    if (minOrderCents === null || minOrderCents < 0) {
      toast.error("Compra mínima inválida");
      return;
    }

    const trimmedMax = maxUsesInput.trim();
    const maxUses = trimmedMax ? Number.parseInt(trimmedMax, 10) : null;
    if (
      trimmedMax &&
      (maxUses === null || !Number.isInteger(maxUses) || maxUses < 1)
    ) {
      toast.error("El límite de usos debe ser un entero >= 1");
      return;
    }

    setSubmitting(true);
    try {
      const res = await upsertLoyaltyCouponAction({
        id: coupon?.id,
        code: code.toUpperCase(),
        description: description || null,
        discountType,
        discountValue,
        minOrderCents,
        maxUses,
        startsAt: startsAt ? `${startsAt}T00:00:00.000Z` : null,
        endsAt: endsAt ? `${endsAt}T23:59:59.999Z` : null,
        isActive,
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      toast.success(
        coupon
          ? `Cupón ${res.data.code} actualizado`
          : `Cupón ${res.data.code} creado`,
      );
      onSaved(res.data);
      router.refresh();
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label={esMxMessages.loyalty.coupons.code} required>
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder={esMxMessages.loyalty.coupons.codePlaceholder}
            className="font-mono uppercase"
            required
          />
        </FormField>

        <FormField label={esMxMessages.loyalty.coupons.discountType}>
          <Select
            value={discountType}
            onValueChange={(val) => {
              setDiscountType(val as CouponDiscountType);
              setDiscountInput(val === "PERCENT" ? "10" : "50.00");
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="PERCENT">
                {esMxMessages.loyalty.coupons.typePercent}
              </SelectItem>
              <SelectItem value="FIXED_CENTS">
                {esMxMessages.loyalty.coupons.typeFixed}
              </SelectItem>
            </SelectContent>
          </Select>
        </FormField>
      </div>

      <FormField label="Descripción">
        <Input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Ej. 15% en tu primer pedido en línea"
        />
      </FormField>

      <div className="grid gap-3 sm:grid-cols-3">
        <FormField
          label={
            discountType === "PERCENT"
              ? "Descuento (%)"
              : "Descuento ($ MXN)"
          }
          required
        >
          <Input
            value={discountInput}
            onChange={(e) => setDiscountInput(e.target.value)}
            className="tabular-nums"
            inputMode="decimal"
            required
          />
        </FormField>

        <FormField label={`${esMxMessages.loyalty.coupons.minOrderAmount} ($)`}>
          <Input
            value={minOrderInput}
            onChange={(e) => setMinOrderInput(e.target.value)}
            className="tabular-nums"
            inputMode="decimal"
          />
        </FormField>

        <FormField label={esMxMessages.loyalty.coupons.maxUses}>
          <Input
            type="number"
            min={1}
            step={1}
            value={maxUsesInput}
            onChange={(e) => setMaxUsesInput(e.target.value)}
            placeholder={esMxMessages.loyalty.coupons.unlimitedUses}
            className="tabular-nums"
          />
        </FormField>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label={esMxMessages.loyalty.coupons.validFrom}>
          <Input
            type="date"
            value={startsAt}
            onChange={(e) => setStartsAt(e.target.value)}
            className="tabular-nums"
          />
        </FormField>

        <FormField label={esMxMessages.loyalty.coupons.validUntil}>
          <Input
            type="date"
            value={endsAt}
            onChange={(e) => setEndsAt(e.target.value)}
            className="tabular-nums"
          />
        </FormField>
      </div>

      <div className="flex items-center justify-between rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2.5">
        <span className="text-sm font-medium text-[var(--ink-primary)]">
          Cupón activo para canje
        </span>
        <Switch
          checked={isActive}
          onCheckedChange={setIsActive}
          aria-label="Cupón activo"
        />
      </div>

      <DialogFooter className="pt-2">
        <Button
          type="button"
          variant="glass"
          className="min-h-11"
          onClick={onClose}
        >
          {esMxMessages.common.cancel}
        </Button>
        <Button
          type="submit"
          variant="primary"
          className="min-h-11"
          disabled={submitting}
        >
          {submitting ? "Guardando..." : esMxMessages.loyalty.coupons.saveCoupon}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function CouponFormDialog({
  open,
  onOpenChange,
  coupon,
  onSaved,
}: CouponFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {coupon
              ? esMxMessages.loyalty.coupons.edit
              : esMxMessages.loyalty.coupons.create}
          </DialogTitle>
          <DialogDescription>
            Configura códigos promocionales por porcentaje o monto fijo con reglas de vigencia y consumo mínimo.
          </DialogDescription>
        </DialogHeader>

        {open ? (
          <CouponFormContent
            key={coupon?.id ?? "new"}
            coupon={coupon}
            onSaved={onSaved}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
