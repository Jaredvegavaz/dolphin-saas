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
  toast,
} from "@dolphin/ui";
import { upsertLoyaltyCouponAction } from "@/actions/crm-loyalty";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { SettingRow } from "@/components/screen/SettingRow";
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
  onDelete: (() => void) | null;
}

function CouponFormContent({
  coupon,
  onSaved,
  onDelete,
  onClose,
}: {
  coupon: LoyaltyCouponDto | null;
  onSaved: (coupon: LoyaltyCouponDto) => void;
  onDelete: (() => void) | null;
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
      toast.error("Los usos deben ser un número entero, mínimo 1");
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
    <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
      <FormField label="Código" hint="Es lo que escribe o dice el cliente" required>
        <Input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder={esMxMessages.loyalty.coupons.codePlaceholder}
          className="uppercase"
          required
        />
      </FormField>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Descuento" required>
          <Input
            value={discountInput}
            onChange={(e) => setDiscountInput(e.target.value)}
            className="tabular-nums"
            inputMode="decimal"
            required
          />
        </FormField>
        <FormField label="En">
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
              <SelectItem value="PERCENT">Porcentaje (%)</SelectItem>
              <SelectItem value="FIXED_CENTS">Pesos ($)</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
      </div>

      <MoreOptions hint="Compra mínima, número de usos, fechas y descripción">
        <FormField label="Descripción">
          <Input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ej. 15% en tu primer pedido en línea"
          />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Compra mínima">
            <Input
              value={minOrderInput}
              onChange={(e) => setMinOrderInput(e.target.value)}
              className="tabular-nums"
              inputMode="decimal"
            />
          </FormField>
          <FormField label="Cuántas veces se puede usar">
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
        {onDelete ? (
          <Button
            type="button"
            variant="ghost"
            className="-ml-3 self-start text-[var(--status-danger)]"
            onClick={onDelete}
          >
            Eliminar cupón
          </Button>
        ) : null}
      </MoreOptions>

      {coupon ? (
        <SettingRow label="Se puede usar" checked={isActive} onCheckedChange={setIsActive} />
      ) : null}

      <DialogFooter>
        <Button type="button" variant="glass" onClick={onClose}>
          {esMxMessages.common.cancel}
        </Button>
        <Button type="submit" variant="primary" loading={submitting}>
          Guardar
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
  onDelete,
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
            Un código que baja el precio de la cuenta.
          </DialogDescription>
        </DialogHeader>

        {open ? (
          <CouponFormContent
            key={coupon?.id ?? "new"}
            coupon={coupon}
            onSaved={onSaved}
            onDelete={onDelete}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
