import { applyBasisPoints, formatCentsToMxn } from "@dolphin/domain";

export interface CouponCandidate {
  id: string;
  code: string;
  description: string | null;
  discountType: "PERCENT" | "FIXED_CENTS";
  discountValue: number;
  minOrderCents: number;
  maxUses: number | null;
  usedCount: number;
  startsAt: Date | null;
  endsAt: Date | null;
  isActive: boolean;
}

export type CouponEvaluationResult =
  | {
      valid: true;
      couponId: string;
      code: string;
      description: string | null;
      discountType: "PERCENT" | "FIXED_CENTS";
      discountValue: number;
      discountCents: number;
    }
  | {
      valid: false;
      error: string;
    };

/**
 * Evaluates coupon eligibility and computes authoritative discount cents on the server.
 */
export function evaluateCouponEligibility(
  coupon: CouponCandidate | null,
  itemsSubtotalCents: number,
  now: Date = new Date(),
): CouponEvaluationResult {
  if (!coupon || !coupon.isActive) {
    return { valid: false, error: "Cupón inválido o inactivo" };
  }

  if (coupon.startsAt && coupon.startsAt.getTime() > now.getTime()) {
    return { valid: false, error: "Este cupón aún no inicia su vigencia" };
  }

  if (coupon.endsAt && coupon.endsAt.getTime() <= now.getTime()) {
    return { valid: false, error: "Este cupón ya expiró" };
  }

  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
    return { valid: false, error: "Este cupón alcanzó el límite de usos" };
  }

  const safeSubtotal = Math.max(0, Math.trunc(itemsSubtotalCents));
  if (safeSubtotal <= 0) {
    return { valid: false, error: "Agrega platillos antes de aplicar un cupón" };
  }

  if (safeSubtotal < coupon.minOrderCents) {
    return {
      valid: false,
      error: `Compra mínima de ${formatCentsToMxn(coupon.minOrderCents)} para usar este cupón`,
    };
  }

  let discountCents = 0;
  if (coupon.discountType === "PERCENT") {
    const clampedBps = Math.max(0, Math.min(10000, Math.trunc(coupon.discountValue)));
    discountCents = Math.min(safeSubtotal, applyBasisPoints(safeSubtotal, clampedBps));
  } else {
    discountCents = Math.min(safeSubtotal, Math.max(0, Math.trunc(coupon.discountValue)));
  }

  if (discountCents <= 0) {
    return { valid: false, error: "El cupón no genera descuento sobre este pedido" };
  }

  return {
    valid: true,
    couponId: coupon.id,
    code: coupon.code,
    description: coupon.description,
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    discountCents,
  };
}
