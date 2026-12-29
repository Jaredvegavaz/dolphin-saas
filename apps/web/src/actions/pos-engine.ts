import {
  assertMemberPermission,
  assertPosPermission,
  createId,
  hasMemberPermission,
  hasPosPermission,
  Prisma,
  type PermissionKey,
  type TenantTxClient,
} from "@dolphin/db";
import {
  calculateNextOrderNumber,
  getDailyOrderNumberDateRange,
} from "@dolphin/domain";
import type { PosPermissionsDto } from "@/components/pos/types";
import type { OrderAllowanceDto } from "@/lib/order-controls";
import { lockBranchFolios } from "@/lib/order-locks";
import type { TenantSessionContext } from "@/lib/session";

export function hasEffectivePosPermission(
  ctx: TenantSessionContext,
  permission: PermissionKey,
): boolean {
  if (ctx.operator) {
    return hasPosPermission(ctx.operator.posRole, permission);
  }
  return hasMemberPermission(ctx.memberRole, permission);
}

export function assertEffectivePosPermission(
  ctx: TenantSessionContext,
  permission: PermissionKey,
): void {
  if (ctx.operator) {
    assertPosPermission(ctx.operator.posRole, permission);
    return;
  }
  assertMemberPermission(ctx.memberRole, permission);
}

export function getPosPermissionsDto(
  ctx: TenantSessionContext,
  allowance: OrderAllowanceDto,
): PosPermissionsDto {
  return {
    canTakeOrders: hasEffectivePosPermission(ctx, "canTakeOrders"),
    canSettlePayments: hasEffectivePosPermission(ctx, "canSettlePayments"),
    canManageCatalog: hasEffectivePosPermission(ctx, "canManageCatalog"),
    allowance,
  };
}

export async function writePosAuditLog(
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

export async function resolveTerminalAndSession(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
) {
  const [terminal, activeSession] = await Promise.all([
    tx.posTerminalConfig.findFirst({
      where: { locationId: ctx.location.id, isActive: true },
      orderBy: { createdAt: "asc" },
    }),
    tx.posSession.findFirst({
      where: { locationId: ctx.location.id, state: "OPENED" },
      orderBy: { openedAt: "desc" },
    }),
  ]);

  return { terminal, activeSession };
}

export async function allocateDailyOrderMeta(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
  activeSessionOpenedAt: Date | null,
): Promise<{ dailyFolio: number; orderNumber: string; ticketCode: string }> {
  const now = new Date();
  const range = getDailyOrderNumberDateRange(
    ctx.location.timezone,
    activeSessionOpenedAt,
    now,
  );

  await lockBranchFolios(tx, ctx.location.id);
  const lastOrder = await tx.posOrder.findFirst({
    where: {
      locationId: ctx.location.id,
      createdAt: { gte: range.start, lte: range.end },
    },
    orderBy: { dailyFolio: "desc" },
    select: { dailyFolio: true },
  });

  const dailyFolio = calculateNextOrderNumber(lastOrder?.dailyFolio ?? null);
  const slugPrefix =
    ctx.location.slug
      .replace(/[^a-zA-Z0-9]/g, "")
      .slice(0, 3)
      .toUpperCase() || "POS";
  const year = new Intl.DateTimeFormat("en-CA", {
    timeZone: ctx.location.timezone,
    year: "numeric",
  }).format(now);
  const suffix = createId().slice(-4).toUpperCase();
  const orderNumber = `${slugPrefix}-${year}-${String(dailyFolio).padStart(4, "0")}-${suffix}`;
  const ticketCode = `${slugPrefix}${String(dailyFolio).padStart(3, "0")}${suffix.slice(0, 2)}`;

  return { dailyFolio, orderNumber, ticketCode };
}
