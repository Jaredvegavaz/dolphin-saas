"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getTenantDb, withTenantTransaction } from "@dolphin/db";
import type {
  PublicOrderTrackingDto,
  StorefrontActionResult,
} from "@/components/storefront/types";
import {
  COUPON_LIMIT,
  DELIVERY_ZONE_LIMIT,
  ONLINE_ORDER_LIMIT,
  takeAttempt,
} from "@/lib/attempt-limit";
import { extractClientIp } from "@/lib/client-ip";
import {
  matchDeliveryZoneForPostalCode,
  type DeliveryZoneMatchResult,
} from "@/lib/storefront/delivery-zones";
import { evaluateCouponEligibility } from "@/lib/storefront/pricing";
import { normalizeMxPhoneToE164 } from "@/lib/storefront/tokens";
import {
  checkPostalCodeSchema,
  createStorefrontOrderSchema,
  validateStorefrontCouponSchema,
  type CheckPostalCodeInput,
  type CreateStorefrontOrderInput,
  type ValidateStorefrontCouponInput,
} from "@/schemas/storefront";
import type { BranchPricingScope } from "./storefront-dispatch-helpers";
import { executeCreateStorefrontOrder } from "./storefront-order-creation";
import {
  prepareSelfOrderCartLines,
  resolveBranchTaxAndPricelist,
} from "./storefront-pricing-helpers";
import {
  getPublicOrderTrackingByToken,
  resolvePublicStorefrontTarget,
} from "./storefront-public-queries";

export async function checkStorefrontDeliveryZoneAction(
  rawInput: CheckPostalCodeInput,
): Promise<StorefrontActionResult<DeliveryZoneMatchResult>> {
  const parsed = checkPostalCodeSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Código postal inválido",
    };
  }

  const attempt = takeAttempt(DELIVERY_ZONE_LIMIT, extractClientIp(await headers()));
  if (!attempt.ok) return attempt;

  const target = await resolvePublicStorefrontTarget(parsed.data.slug);
  if (!target || !target.isPublished) {
    return { ok: false, error: "Tienda en línea no disponible" };
  }
  if (!target.header.deliveryEnabled) {
    return {
      ok: false,
      error: "Esta sucursal no tiene entregas a domicilio habilitadas",
    };
  }

  const db = getTenantDb({
    organizationId: target.organizationId,
    locationId: target.locationId,
  });

  const zones = await db.deliveryZone.findMany({
    where: { locationId: target.locationId, isActive: true },
    orderBy: [{ feeCents: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      postalCodes: true,
      feeCents: true,
      freeDeliveryOverCents: true,
      minOrderCents: true,
      estimatedMinutes: true,
      isActive: true,
    },
  });

  return {
    ok: true,
    data: matchDeliveryZoneForPostalCode(
      zones,
      parsed.data.postalCode,
      parsed.data.itemsSubtotalCents,
    ),
  };
}

export async function validateStorefrontCouponAction(
  rawInput: ValidateStorefrontCouponInput,
): Promise<
  StorefrontActionResult<{
    code: string;
    description: string | null;
    discountType: "PERCENT" | "FIXED_CENTS";
    discountValue: number;
    discountCents: number;
    itemsSubtotalCents: number;
  }>
> {
  const parsed = validateStorefrontCouponSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Cupón inválido",
    };
  }

  const attempt = takeAttempt(COUPON_LIMIT, extractClientIp(await headers()));
  if (!attempt.ok) return attempt;

  const target = await resolvePublicStorefrontTarget(parsed.data.slug);
  if (!target || !target.isPublished) {
    return { ok: false, error: "Tienda en línea no disponible" };
  }

  const scope: BranchPricingScope = {
    organizationId: target.organizationId,
    locationId: target.locationId,
    organizationName: target.header.organizationName,
    locationSlug: target.locationSlug,
    timezone: target.header.timezone,
    taxZone: target.taxZone,
  };

  try {
    const res = await withTenantTransaction(
      { organizationId: target.organizationId, locationId: target.locationId },
      async (tx) => {
        const now = new Date();
        const pricingCtx = await resolveBranchTaxAndPricelist(tx, scope);
        const cartRes = await prepareSelfOrderCartLines(
          tx,
          scope,
          parsed.data.items,
          pricingCtx,
          now,
        );
        if (!cartRes.ok) {
          return { ok: false as const, error: cartRes.error };
        }

        const coupon = await tx.loyaltyCoupon.findFirst({
          where: { code: parsed.data.code, isActive: true },
          select: {
            id: true,
            code: true,
            description: true,
            discountType: true,
            discountValue: true,
            minOrderCents: true,
            maxUses: true,
            usedCount: true,
            startsAt: true,
            endsAt: true,
            isActive: true,
          },
        });

        const evaluation = evaluateCouponEligibility(
          coupon,
          cartRes.itemsSubtotalInclCents,
          now,
        );
        if (!evaluation.valid) {
          return { ok: false as const, error: evaluation.error };
        }

        return {
          ok: true as const,
          data: {
            code: evaluation.code,
            description: evaluation.description,
            discountType: evaluation.discountType,
            discountValue: evaluation.discountValue,
            discountCents: evaluation.discountCents,
            itemsSubtotalCents: cartRes.itemsSubtotalInclCents,
          },
        };
      },
    );

    return res;
  } catch {
    return { ok: false, error: "No pudimos validar el cupón" };
  }
}

export async function createStorefrontOrderAction(
  rawInput: CreateStorefrontOrderInput,
): Promise<
  StorefrontActionResult<{
    orderNumber: string;
    trackingToken: string;
    redirectUrl: string;
  }>
> {
  const parsed = createStorefrontOrderSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Revisa los datos de tu pedido",
    };
  }

  const normalizedPhone = normalizeMxPhoneToE164(parsed.data.customerPhone);
  if (!normalizedPhone) {
    return {
      ok: false,
      error: "Ingresa un teléfono válido de al menos 10 dígitos",
    };
  }

  const attempt = takeAttempt(ONLINE_ORDER_LIMIT, extractClientIp(await headers()));
  if (!attempt.ok) return attempt;

  const target = await resolvePublicStorefrontTarget(parsed.data.slug);
  if (!target || !target.isPublished) {
    return { ok: false, error: "Tienda en línea no disponible" };
  }
  if (!target.header.isOpen) {
    return {
      ok: false,
      error: "La sucursal se encuentra cerrada en este momento",
    };
  }
  if (parsed.data.serviceType === "TAKEOUT" && !target.header.pickupEnabled) {
    return {
      ok: false,
      error: "La opción de recoger en sucursal no está activa",
    };
  }
  if (
    parsed.data.serviceType === "DELIVERY" &&
    !target.header.deliveryEnabled
  ) {
    return {
      ok: false,
      error: "La entrega a domicilio no está activa en esta sucursal",
    };
  }

  const scope: BranchPricingScope = {
    organizationId: target.organizationId,
    locationId: target.locationId,
    organizationName: target.header.organizationName,
    locationSlug: target.locationSlug,
    timezone: target.header.timezone,
    taxZone: target.taxZone,
  };

  try {
    const res = await withTenantTransaction(
      { organizationId: target.organizationId, locationId: target.locationId },
      (tx) =>
        executeCreateStorefrontOrder(tx, scope, parsed.data, normalizedPhone),
    );

    if ("error" in res) {
      return { ok: false, error: res.error };
    }

    revalidatePath("/cocina");
    revalidatePath("/pos");
    revalidatePath("/app/pedidos");
    revalidatePath("/app/clientes");
    return { ok: true, data: res };
  } catch {
    return { ok: false, error: "No pudimos registrar tu pedido en este momento" };
  }
}

export async function getPublicOrderTrackingStatusAction(
  slug: string,
  trackingToken: string,
): Promise<StorefrontActionResult<PublicOrderTrackingDto>> {
  const dto = await getPublicOrderTrackingByToken(slug, trackingToken);
  if (!dto) {
    return { ok: false, error: "Pedido no encontrado o enlace expirado" };
  }
  return { ok: true, data: dto };
}
