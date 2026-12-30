"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Button,
  FormField,
  GlassPanel,
  Input,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  toast,
} from "@dolphin/ui";
import {
  checkStorefrontDeliveryZoneAction,
  createStorefrontOrderAction,
  validateStorefrontCouponAction,
} from "@/actions/storefront-public-actions";
import { formatMxn } from "@/components/pos/types";
import type { DeliveryZoneMatchResult } from "@/lib/storefront/delivery-zones";
import { useActionTransition } from "@/lib/use-action-transition";
import {
  StorefrontCartDeliveryCoupon,
  type AppliedCouponState,
} from "./StorefrontCartDeliveryCoupon";
import { StorefrontCartLinesList } from "./StorefrontCartLinesList";
import { StorefrontPrivacyNote } from "./StorefrontPrivacyNote";
import type { StorefrontServiceMode } from "./StorefrontHeader";
import type { StorefrontCartDraftItem } from "./StorefrontItemSheet";
import type { PublicStorefrontHeaderDto } from "./types";

export function StorefrontCartDrawer({
  open,
  onOpenChange,
  storefront,
  serviceMode,
  cart,
  postalCode,
  onPostalCodeChange,
  deliveryCheck,
  onDeliveryCheckChange,
  onUpdateQty,
  onRemoveItem,
  onOrderSuccess,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  storefront: PublicStorefrontHeaderDto;
  serviceMode: StorefrontServiceMode;
  cart: StorefrontCartDraftItem[];
  postalCode: string;
  onPostalCodeChange: (next: string) => void;
  deliveryCheck: DeliveryZoneMatchResult | null;
  onDeliveryCheckChange: (next: DeliveryZoneMatchResult | null) => void;
  onUpdateQty: (localId: string, qty: number) => void;
  onRemoveItem: (localId: string) => void;
  onOrderSuccess: () => void;
}) {
  const router = useRouter();
  const [isCheckingZone, startZoneCheck] = useActionTransition();
  const [isValidatingCoupon, startCouponCheck] = useActionTransition();
  const [isSubmitting, startSubmit] = useActionTransition();

  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] =
    useState<AppliedCouponState | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryNotes, setDeliveryNotes] = useState("");

  const itemsSubtotalCents = cart.reduce(
    (sum, item) => sum + item.unitEstimatedCents * item.qty,
    0,
  );
  const deliveryFeeCents =
    serviceMode === "DELIVERY" && deliveryCheck?.covered
      ? deliveryCheck.feeCents
      : 0;
  const discountCents = appliedCoupon
    ? Math.min(itemsSubtotalCents, appliedCoupon.discountCents)
    : 0;
  const totalEstimatedCents = Math.max(
    0,
    itemsSubtotalCents - discountCents + deliveryFeeCents,
  );

  function buildItemPayload() {
    return cart.map((item) => ({
      clientLineUuid: item.clientLineUuid,
      menuItemId: item.menuItem.id,
      variantId: item.variantId,
      qty: item.qty,
      selectedModifiers: item.selectedModifiers,
      comboSelections: item.comboSelections,
      kitchenNote: null,
      customerNote: item.customerNote,
    }));
  }

  function handleCheckPostalCode() {
    startZoneCheck(async () => {
      const res = await checkStorefrontDeliveryZoneAction({
        slug: storefront.slug,
        postalCode,
        itemsSubtotalCents,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      onDeliveryCheckChange(res.data);
      if (!res.data.covered) {
        toast.error("Este código postal está fuera de nuestra zona de entrega");
      } else {
        toast.success(`Zona ${res.data.zone.name} confirmada`);
      }
    });
  }

  function handleApplyCoupon() {
    if (!couponInput.trim() || cart.length === 0) return;
    startCouponCheck(async () => {
      const res = await validateStorefrontCouponAction({
        slug: storefront.slug,
        code: couponInput.trim(),
        items: buildItemPayload(),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setAppliedCoupon({
        code: res.data.code,
        description: res.data.description,
        discountCents: res.data.discountCents,
      });
      toast.success(`Cupón ${res.data.code} aplicado`);
    });
  }

  function handleSubmitOrder() {
    if (cart.length === 0) return;
    startSubmit(async () => {
      const clientOrderUuid =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `sf-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      const res = await createStorefrontOrderAction({
        slug: storefront.slug,
        clientOrderUuid,
        serviceType: serviceMode,
        customerName,
        customerPhone,
        customerEmail: customerEmail.trim(),
        postalCode: serviceMode === "DELIVERY" ? postalCode : undefined,
        deliveryAddress:
          serviceMode === "DELIVERY" ? deliveryAddress : undefined,
        deliveryNotes: deliveryNotes.trim() || undefined,
        couponCode: appliedCoupon?.code,
        paymentPreference:
          serviceMode === "DELIVERY" ? "PAY_ON_DELIVERY" : "PAY_AT_PICKUP",
        items: buildItemPayload(),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Pedido #${res.data.orderNumber} recibido`);
      onOrderSuccess();
      onOpenChange(false);
      router.push(res.data.redirectUrl);
    });
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex flex-col gap-4 overflow-y-auto sm:max-w-lg"
      >
        <SheetHeader>
          <SheetTitle>Tu pedido</SheetTitle>
          <SheetDescription>
            {serviceMode === "DELIVERY"
              ? "Entrega a domicilio — pago al recibir"
              : `Recoger en ${storefront.branchName} (${storefront.prepTimeMinutesDefault} min aprox.)`}
          </SheetDescription>
        </SheetHeader>

        {cart.length === 0 ? (
          <GlassPanel plane={1} radius="card" className="p-6 text-center">
            <p className="text-sm font-medium text-[var(--ink-primary)]">
              Tu pedido está vacío
            </p>
            <p className="mt-1 text-xs text-[var(--ink-secondary)]">
              Explora el menú y agrega tus platillos favoritos.
            </p>
          </GlassPanel>
        ) : (
          <div className="flex flex-col gap-4">
            <StorefrontCartLinesList
              lines={cart}
              onUpdateQty={onUpdateQty}
              onRemoveItem={onRemoveItem}
            />

            <StorefrontCartDeliveryCoupon
              serviceMode={serviceMode}
              postalCode={postalCode}
              onPostalCodeChange={onPostalCodeChange}
              deliveryCheck={deliveryCheck}
              onDeliveryCheckReset={() => onDeliveryCheckChange(null)}
              isCheckingZone={isCheckingZone}
              onCheckPostalCode={handleCheckPostalCode}
              deliveryAddress={deliveryAddress}
              onDeliveryAddressChange={setDeliveryAddress}
              couponInput={couponInput}
              onCouponInputChange={setCouponInput}
              appliedCoupon={appliedCoupon}
              onRemoveCoupon={() => {
                setAppliedCoupon(null);
                setCouponInput("");
              }}
              isValidatingCoupon={isValidatingCoupon}
              onApplyCoupon={handleApplyCoupon}
            />

            <div className="flex flex-col gap-3">
              <FormField label="Tu nombre" htmlFor="sf-name" required>
                <Input
                  id="sf-name"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Nombre completo"
                  maxLength={100}
                />
              </FormField>
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="Teléfono (10 dígitos)" htmlFor="sf-phone" required>
                  <Input
                    id="sf-phone"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="55 1234 5678"
                    inputMode="tel"
                    maxLength={25}
                  />
                </FormField>
                <FormField label="Correo (opcional)" htmlFor="sf-email">
                  <Input
                    id="sf-email"
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="tu@correo.mx"
                    maxLength={120}
                  />
                </FormField>
              </div>
              <FormField
                label="Notas para cocina o entrega (opcional)"
                htmlFor="sf-notes"
              >
                <Input
                  id="sf-notes"
                  value={deliveryNotes}
                  onChange={(e) => setDeliveryNotes(e.target.value)}
                  placeholder="Ej. tocar timbre 2, servilletas extra..."
                  maxLength={200}
                />
              </FormField>
              <StorefrontPrivacyNote
                storefront={storefront}
                uses={
                  serviceMode === "DELIVERY"
                    ? "tu nombre, teléfono, correo y dirección para preparar, cobrar y entregar tu pedido, y guarda tu historial"
                    : "tu nombre, teléfono y correo para preparar y cobrar tu pedido, y guarda tu historial"
                }
              />
            </div>

            <Separator />

            <div className="flex flex-col gap-1.5 text-sm">
              <div className="flex justify-between text-[var(--ink-secondary)]">
                <span>Subtotal artículos</span>
                <span className="tabular-nums">
                  {formatMxn(itemsSubtotalCents)}
                </span>
              </div>
              {discountCents > 0 ? (
                <div className="flex justify-between text-[var(--status-available)]">
                  <span>Descuento ({appliedCoupon?.code})</span>
                  <span className="tabular-nums">
                    -{formatMxn(discountCents)}
                  </span>
                </div>
              ) : null}
              {serviceMode === "DELIVERY" ? (
                <div className="flex justify-between text-[var(--ink-secondary)]">
                  <span>Envío</span>
                  <span className="tabular-nums">
                    {deliveryCheck?.covered
                      ? deliveryFeeCents === 0
                        ? "Gratis"
                        : formatMxn(deliveryFeeCents)
                      : "Por verificar CP"}
                  </span>
                </div>
              ) : null}
              <div className="flex justify-between pt-1 text-base font-semibold text-[var(--ink-primary)]">
                <span>Total (IVA incluido)</span>
                <span className="tabular-nums">
                  {formatMxn(totalEstimatedCents)}
                </span>
              </div>
            </div>

            <Button
              variant="primary"
              size="lg"
              loading={isSubmitting}
              disabled={
                !storefront.isOpen ||
                (serviceMode === "DELIVERY" &&
                  Boolean(
                    deliveryCheck &&
                      (!deliveryCheck.covered || !deliveryCheck.meetsMinOrder),
                  ))
              }
              onClick={handleSubmitOrder}
              className="w-full"
            >
              {!storefront.isOpen
                ? "Sucursal cerrada temporalmente"
                : `Confirmar pedido · ${formatMxn(totalEstimatedCents)}`}
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
