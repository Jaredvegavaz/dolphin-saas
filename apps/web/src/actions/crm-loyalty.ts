"use server";

import { createId, withTenantTransaction } from "@dolphin/db";
import type { LoyaltyCouponDto, LoyaltyProgramDto } from "@/components/crm/types";
import { requireTenantContext } from "@/lib/session";
import {
  loyaltyCouponUpsertSchema,
  loyaltyProgramUpsertSchema,
  toggleLoyaltyCouponStatusSchema,
  type LoyaltyCouponUpsertInput,
  type LoyaltyProgramUpsertInput,
  type ToggleLoyaltyCouponStatusInput,
} from "@/schemas/crm";
import {
  canManageLoyaltyContext,
  revalidateCrmPaths,
  serializeLoyaltyCoupon,
  serializeLoyaltyProgram,
  writeCrmAuditLog,
  type CrmActionResult,
} from "./crm-shared";

export async function upsertLoyaltyProgramAction(
  rawInput: LoyaltyProgramUpsertInput,
): Promise<CrmActionResult<LoyaltyProgramDto>> {
  const parsed = loyaltyProgramUpsertSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ??
        "Reglas del programa de lealtad inválidas",
    };
  }

  const ctx = await requireTenantContext();
  if (!canManageLoyaltyContext(ctx)) {
    return {
      ok: false,
      error: "No tienes permisos para configurar el programa de lealtad",
    };
  }

  const data = parsed.data;

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const existing = data.id
        ? await tx.loyaltyProgram.findFirst({ where: { id: data.id } })
        : await tx.loyaltyProgram.findFirst({
            orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
          });

      if (existing) {
        const nameConflict = await tx.loyaltyProgram.findFirst({
          where: { name: data.name, id: { not: existing.id } },
          select: { id: true },
        });
        if (nameConflict) {
          return {
            error: "Ya existe otro programa de lealtad con ese nombre" as const,
          };
        }

        const updated = await tx.loyaltyProgram.update({
          where: { id: existing.id },
          data: {
            name: data.name,
            earnCentsPerPoint: data.earnCentsPerPoint,
            redeemCentsPerPoint: data.redeemCentsPerPoint,
            minRedeemPoints: data.minRedeemPoints,
            pointsExpiryDays: data.pointsExpiryDays,
            isActive: data.isActive,
          },
        });

        await writeCrmAuditLog(tx, ctx, {
          action: "loyalty_program.updated",
          entityType: "LoyaltyProgram",
          entityId: updated.id,
          metadata: {
            name: updated.name,
            earnCentsPerPoint: updated.earnCentsPerPoint,
            redeemCentsPerPoint: updated.redeemCentsPerPoint,
            isActive: updated.isActive,
          },
        });

        return { program: serializeLoyaltyProgram(updated) };
      }

      const created = await tx.loyaltyProgram.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          name: data.name,
          earnCentsPerPoint: data.earnCentsPerPoint,
          redeemCentsPerPoint: data.redeemCentsPerPoint,
          minRedeemPoints: data.minRedeemPoints,
          pointsExpiryDays: data.pointsExpiryDays,
          isActive: data.isActive,
        },
      });

      await writeCrmAuditLog(tx, ctx, {
        action: "loyalty_program.created",
        entityType: "LoyaltyProgram",
        entityId: created.id,
        metadata: { name: created.name },
      });

      return { program: serializeLoyaltyProgram(created) };
    });

    if ("error" in res && res.error) {
      return { ok: false, error: res.error };
    }

    revalidateCrmPaths();
    return { ok: true, data: res.program };
  } catch {
    return {
      ok: false,
      error: "No pudimos guardar el programa de lealtad",
    };
  }
}

export async function upsertLoyaltyCouponAction(
  rawInput: LoyaltyCouponUpsertInput,
): Promise<CrmActionResult<LoyaltyCouponDto>> {
  const parsed = loyaltyCouponUpsertSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Datos de cupón inválidos",
    };
  }

  const ctx = await requireTenantContext();
  if (!canManageLoyaltyContext(ctx)) {
    return {
      ok: false,
      error: "No tienes permisos para administrar cupones",
    };
  }

  const data = parsed.data;
  const startsAt = data.startsAt ? new Date(data.startsAt) : null;
  const endsAt = data.endsAt ? new Date(data.endsAt) : null;

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const duplicate = await tx.loyaltyCoupon.findFirst({
        where: {
          code: data.code,
          ...(data.id ? { id: { not: data.id } } : {}),
        },
        select: { id: true },
      });
      if (duplicate) {
        return {
          error: `Ya existe un cupón con el código ${data.code}` as const,
        };
      }

      if (data.id) {
        const existing = await tx.loyaltyCoupon.findFirst({
          where: { id: data.id },
          select: { id: true },
        });
        if (!existing) {
          return { error: "Cupón no encontrado" as const };
        }

        const updated = await tx.loyaltyCoupon.update({
          where: { id: existing.id },
          data: {
            code: data.code,
            description: data.description ?? null,
            discountType: data.discountType,
            discountValue: data.discountValue,
            minOrderCents: data.minOrderCents,
            maxUses: data.maxUses,
            startsAt,
            endsAt,
            isActive: data.isActive,
          },
        });

        await writeCrmAuditLog(tx, ctx, {
          action: "loyalty_coupon.updated",
          entityType: "LoyaltyCoupon",
          entityId: updated.id,
          metadata: { code: updated.code, isActive: updated.isActive },
        });

        return { coupon: serializeLoyaltyCoupon(updated) };
      }

      const program = await tx.loyaltyProgram.findFirst({
        orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
        select: { id: true },
      });

      const created = await tx.loyaltyCoupon.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          programId: program?.id ?? null,
          code: data.code,
          description: data.description ?? null,
          discountType: data.discountType,
          discountValue: data.discountValue,
          minOrderCents: data.minOrderCents,
          maxUses: data.maxUses,
          startsAt,
          endsAt,
          isActive: data.isActive,
        },
      });

      await writeCrmAuditLog(tx, ctx, {
        action: "loyalty_coupon.created",
        entityType: "LoyaltyCoupon",
        entityId: created.id,
        metadata: { code: created.code },
      });

      return { coupon: serializeLoyaltyCoupon(created) };
    });

    if ("error" in res && res.error) {
      return { ok: false, error: res.error };
    }

    revalidateCrmPaths();
    return { ok: true, data: res.coupon };
  } catch {
    return { ok: false, error: "No pudimos guardar el cupón" };
  }
}

export async function toggleLoyaltyCouponStatusAction(
  rawInput: ToggleLoyaltyCouponStatusInput,
): Promise<CrmActionResult<LoyaltyCouponDto>> {
  const parsed = toggleLoyaltyCouponStatusSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: "Parámetros inválidos" };
  }

  const ctx = await requireTenantContext();
  if (!canManageLoyaltyContext(ctx)) {
    return {
      ok: false,
      error: "No tienes permisos para administrar cupones",
    };
  }

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const existing = await tx.loyaltyCoupon.findFirst({
        where: { id: parsed.data.id },
        select: { id: true, code: true },
      });
      if (!existing) return { error: "Cupón no encontrado" as const };

      const updated = await tx.loyaltyCoupon.update({
        where: { id: existing.id },
        data: { isActive: parsed.data.isActive },
      });

      await writeCrmAuditLog(tx, ctx, {
        action: "loyalty_coupon.toggled",
        entityType: "LoyaltyCoupon",
        entityId: updated.id,
        metadata: { code: updated.code, isActive: updated.isActive },
      });

      return { coupon: serializeLoyaltyCoupon(updated) };
    });

    if ("error" in res && res.error) {
      return { ok: false, error: res.error };
    }

    revalidateCrmPaths();
    return { ok: true, data: res.coupon };
  } catch {
    return { ok: false, error: "No pudimos actualizar el estado del cupón" };
  }
}

export async function deleteLoyaltyCouponAction(
  couponId: string,
): Promise<CrmActionResult<{ id: string }>> {
  const id = couponId.trim();
  if (!id) return { ok: false, error: "Cupón inválido" };

  const ctx = await requireTenantContext();
  if (!canManageLoyaltyContext(ctx)) {
    return {
      ok: false,
      error: "No tienes permisos para eliminar cupones",
    };
  }

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const existing = await tx.loyaltyCoupon.findFirst({
        where: { id },
        select: { id: true, code: true, usedCount: true },
      });
      if (!existing) return { error: "Cupón no encontrado" as const };
      if (existing.usedCount > 0) {
        return {
          error:
            "Este cupón ya fue utilizado; desactívalo en lugar de eliminarlo" as const,
        };
      }

      await tx.loyaltyCoupon.delete({ where: { id: existing.id } });
      await writeCrmAuditLog(tx, ctx, {
        action: "loyalty_coupon.deleted",
        entityType: "LoyaltyCoupon",
        entityId: existing.id,
        metadata: { code: existing.code },
      });
      return { id: existing.id };
    });

    if ("error" in res && res.error) {
      return { ok: false, error: res.error };
    }

    revalidateCrmPaths();
    return { ok: true, data: res };
  } catch {
    return { ok: false, error: "No pudimos eliminar el cupón" };
  }
}
