"use client";

import { Check, MapPin, Tag, X } from "lucide-react";
import {
  Badge,
  Button,
  FormField,
  GlassPanel,
  Input,
  Textarea,
} from "@dolphin/ui";
import { formatMxn } from "@/components/pos/types";
import type { DeliveryZoneMatchResult } from "@/lib/storefront/delivery-zones";
import type { StorefrontServiceMode } from "./StorefrontHeader";

export interface AppliedCouponState {
  code: string;
  description: string | null;
  discountCents: number;
}

export function StorefrontCartDeliveryCoupon({
  serviceMode,
  postalCode,
  onPostalCodeChange,
  deliveryCheck,
  onDeliveryCheckReset,
  isCheckingZone,
  onCheckPostalCode,
  deliveryAddress,
  onDeliveryAddressChange,
  couponInput,
  onCouponInputChange,
  appliedCoupon,
  onRemoveCoupon,
  isValidatingCoupon,
  onApplyCoupon,
}: {
  serviceMode: StorefrontServiceMode;
  postalCode: string;
  onPostalCodeChange: (next: string) => void;
  deliveryCheck: DeliveryZoneMatchResult | null;
  onDeliveryCheckReset: () => void;
  isCheckingZone: boolean;
  onCheckPostalCode: () => void;
  deliveryAddress: string;
  onDeliveryAddressChange: (next: string) => void;
  couponInput: string;
  onCouponInputChange: (next: string) => void;
  appliedCoupon: AppliedCouponState | null;
  onRemoveCoupon: () => void;
  isValidatingCoupon: boolean;
  onApplyCoupon: () => void;
}) {
  return (
    <>
      {serviceMode === "DELIVERY" ? (
        <GlassPanel
          plane={1}
          radius="card"
          className="flex flex-col gap-3 p-3.5"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-primary)]">
            <MapPin
              className="h-4 w-4 text-[var(--accent-secondary)]"
              aria-hidden="true"
            />
            <span>Verifica tu código postal</span>
          </div>
          <div className="flex gap-2">
            <Input
              value={postalCode}
              onChange={(e) => {
                onPostalCodeChange(
                  e.target.value.replace(/\D/g, "").slice(0, 5),
                );
                onDeliveryCheckReset();
              }}
              placeholder="Ej. 06700"
              inputMode="numeric"
              maxLength={5}
              aria-label="Código postal"
            />
            <Button
              variant="brand"
              size="sm"
              loading={isCheckingZone}
              disabled={postalCode.length !== 5}
              onClick={onCheckPostalCode}
            >
              Verificar
            </Button>
          </div>

          {deliveryCheck ? (
            deliveryCheck.covered ? (
              <div className="flex flex-col gap-1 text-xs">
                <span className="font-medium text-[var(--status-available)]">
                  Zona {deliveryCheck.zone.name} ·{" "}
                  {deliveryCheck.freeDeliveryApplied
                    ? "Envío gratis"
                    : `Envío ${formatMxn(deliveryCheck.feeCents)}`}{" "}
                  · ~{deliveryCheck.zone.estimatedMinutes} min
                </span>
                {!deliveryCheck.meetsMinOrder ? (
                  <span className="text-[var(--status-danger)]">
                    Faltan {formatMxn(deliveryCheck.shortfallForMinOrderCents)}{" "}
                    para alcanzar el mínimo de{" "}
                    {formatMxn(deliveryCheck.zone.minOrderCents)}.
                  </span>
                ) : deliveryCheck.amountToFreeDeliveryCents ? (
                  <span className="text-[var(--ink-secondary)]">
                    Agrega {formatMxn(deliveryCheck.amountToFreeDeliveryCents)}{" "}
                    más para envío gratis.
                  </span>
                ) : null}
              </div>
            ) : (
              <p className="text-xs text-[var(--status-danger)]">
                Lo sentimos, este código postal está fuera de nuestra zona de
                entrega.
              </p>
            )
          ) : null}

          <FormField label="Dirección de entrega" htmlFor="sf-address" required>
            <Textarea
              id="sf-address"
              rows={2}
              value={deliveryAddress}
              onChange={(e) => onDeliveryAddressChange(e.target.value)}
              placeholder="Calle, número exterior/interior, colonia y referencias"
              maxLength={240}
            />
          </FormField>
        </GlassPanel>
      ) : null}

      <GlassPanel
        plane={1}
        radius="card"
        className="flex flex-col gap-2.5 p-3.5"
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)]">
          <Tag
            className="h-3.5 w-3.5 text-[var(--accent-secondary)]"
            aria-hidden="true"
          />
          Cupón promocional
        </span>
        {appliedCoupon ? (
          <div className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] bg-[var(--status-available-soft)] px-3 py-2">
            <div className="min-w-0">
              <Badge variant="available" size="sm">
                <Check className="h-3 w-3" aria-hidden="true" />
                {appliedCoupon.code}
              </Badge>
              {appliedCoupon.description ? (
                <p className="mt-0.5 truncate text-xs text-[var(--ink-secondary)]">
                  {appliedCoupon.description}
                </p>
              ) : null}
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Quitar cupón"
              onClick={onRemoveCoupon}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        ) : (
          <div className="flex gap-2">
            <Input
              value={couponInput}
              onChange={(e) => onCouponInputChange(e.target.value.toUpperCase())}
              placeholder="Ej. BIENVENIDO10"
              maxLength={40}
              aria-label="Código de cupón"
            />
            <Button
              variant="glass"
              size="sm"
              loading={isValidatingCoupon}
              disabled={!couponInput.trim()}
              onClick={onApplyCoupon}
            >
              Aplicar
            </Button>
          </div>
        )}
      </GlassPanel>
    </>
  );
}
