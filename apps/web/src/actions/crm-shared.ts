import { revalidatePath } from "next/cache";
import {
  createId,
  hasMemberPermission,
  hasPosPermission,
  Prisma,
  type TenantTxClient,
} from "@dolphin/db";
import type {
  CustomerRowDto,
  LoyaltyCouponDto,
  LoyaltyProgramDto,
} from "@/components/crm/types";
import type { TenantSessionContext } from "@/lib/session";

export type CrmActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export function serializeCustomerRow(row: {
  id: string;
  fullName: string;
  email: string | null;
  phoneE164: string | null;
  birthday: Date | null;
  loyaltyCardCode: string | null;
  preferredLocationId: string | null;
  preferredLocation: { name: string } | null;
  pointsBalance: number;
  totalVisits: number;
  totalSpendCents: number;
  lastVisitAt: Date | null;
  tags: string[];
  notes: string | null;
  marketingOptIn: boolean;
  createdAt: Date;
}): CustomerRowDto {
  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    phoneE164: row.phoneE164,
    birthdayIso: row.birthday ? row.birthday.toISOString() : null,
    loyaltyCardCode: row.loyaltyCardCode,
    preferredLocationId: row.preferredLocationId,
    preferredLocationName: row.preferredLocation?.name ?? null,
    pointsBalance: row.pointsBalance,
    totalVisits: row.totalVisits,
    totalSpendCents: row.totalSpendCents,
    lastVisitAtIso: row.lastVisitAt ? row.lastVisitAt.toISOString() : null,
    tags: row.tags,
    notes: row.notes,
    marketingOptIn: row.marketingOptIn,
    createdAtIso: row.createdAt.toISOString(),
  };
}

export function serializeLoyaltyProgram(row: {
  id: string;
  name: string;
  earnCentsPerPoint: number;
  redeemCentsPerPoint: number;
  minRedeemPoints: number;
  pointsExpiryDays: number | null;
  isActive: boolean;
  updatedAt: Date;
}): LoyaltyProgramDto {
  return {
    id: row.id,
    name: row.name,
    earnCentsPerPoint: row.earnCentsPerPoint,
    redeemCentsPerPoint: row.redeemCentsPerPoint,
    minRedeemPoints: row.minRedeemPoints,
    pointsExpiryDays: row.pointsExpiryDays,
    isActive: row.isActive,
    updatedAtIso: row.updatedAt.toISOString(),
  };
}

export function serializeLoyaltyCoupon(row: {
  id: string;
  programId: string | null;
  code: string;
  description: string | null;
  discountType: LoyaltyCouponDto["discountType"];
  discountValue: number;
  minOrderCents: number;
  maxUses: number | null;
  usedCount: number;
  startsAt: Date | null;
  endsAt: Date | null;
  isActive: boolean;
  createdAt: Date;
}): LoyaltyCouponDto {
  return {
    id: row.id,
    programId: row.programId,
    code: row.code,
    description: row.description,
    discountType: row.discountType,
    discountValue: row.discountValue,
    minOrderCents: row.minOrderCents,
    maxUses: row.maxUses,
    usedCount: row.usedCount,
    startsAtIso: row.startsAt ? row.startsAt.toISOString() : null,
    endsAtIso: row.endsAt ? row.endsAt.toISOString() : null,
    isActive: row.isActive,
    createdAtIso: row.createdAt.toISOString(),
  };
}

export function canEditCustomersContext(ctx: TenantSessionContext): boolean {
  if (
    hasMemberPermission(ctx.memberRole, "canTakeOrders") ||
    hasMemberPermission(ctx.memberRole, "canManageCatalog")
  ) {
    return true;
  }
  return Boolean(
    ctx.operator &&
      (hasPosPermission(ctx.operator.posRole, "canTakeOrders") ||
        hasPosPermission(ctx.operator.posRole, "canManageCatalog")),
  );
}

export function canAdjustPointsContext(ctx: TenantSessionContext): boolean {
  if (
    hasMemberPermission(ctx.memberRole, "canManageCatalog") ||
    hasMemberPermission(ctx.memberRole, "canVoidOrDiscount")
  ) {
    return true;
  }
  return Boolean(
    ctx.operator &&
      (hasPosPermission(ctx.operator.posRole, "canManageCatalog") ||
        hasPosPermission(ctx.operator.posRole, "canVoidOrDiscount")),
  );
}

export function canManageLoyaltyContext(ctx: TenantSessionContext): boolean {
  if (hasMemberPermission(ctx.memberRole, "canManageCatalog")) {
    return true;
  }
  return Boolean(
    ctx.operator && hasPosPermission(ctx.operator.posRole, "canManageCatalog"),
  );
}

export async function writeCrmAuditLog(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
  params: {
    action: string;
    entityType: string;
    entityId: string;
    metadata?: Prisma.InputJsonValue;
  },
): Promise<void> {
  await tx.auditLog.create({
    data: {
      id: createId(),
      organizationId: ctx.organization.id,
      locationId: ctx.location.id,
      actorUserId: ctx.actorUserId,
      actorEmployeeId: ctx.operator?.employeeId ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      metadata: params.metadata ?? {},
    },
  });
}

export function revalidateCrmPaths(): void {
  revalidatePath("/app/clientes");
}
