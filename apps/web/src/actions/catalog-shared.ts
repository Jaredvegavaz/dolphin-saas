import { revalidatePath } from "next/cache";
import {
  createId,
  hasMemberPermission,
  hasPosPermission,
  PermissionDeniedError,
  Prisma,
  type TenantTxClient,
} from "@dolphin/db";
import {
  getTimezoneOffsetMs,
  getTodayDateString,
  getZonedDateRange,
} from "@dolphin/domain";
import { requireTenantContext, type TenantSessionContext } from "@/lib/session";
import type { SnoozeDuration } from "@/schemas/catalog";

export type CatalogActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export function canManageCatalogContext(ctx: TenantSessionContext): boolean {
  if (hasMemberPermission(ctx.memberRole, "canManageCatalog")) {
    return true;
  }
  return Boolean(
    ctx.operator && hasPosPermission(ctx.operator.posRole, "canManageCatalog"),
  );
}

export function canToggleSnoozeContext(ctx: TenantSessionContext): boolean {
  if (canManageCatalogContext(ctx) || ctx.memberRole === "cashier") {
    return true;
  }
  return Boolean(
    ctx.operator &&
      (ctx.operator.posRole === "MANAGER" || ctx.operator.posRole === "CASHIER"),
  );
}

export async function authorizeCatalogAction(
  mode: "manage" | "snooze" = "manage",
  deniedMessage = "No tienes permisos para editar el catálogo",
): Promise<
  | { ok: true; ctx: TenantSessionContext }
  | { ok: false; error: string }
> {
  const ctx = await requireTenantContext();
  const allowed =
    mode === "snooze" ? canToggleSnoozeContext(ctx) : canManageCatalogContext(ctx);
  if (!allowed) {
    return { ok: false, error: deniedMessage };
  }
  return { ok: true, ctx };
}

export function assertCanManageCatalog(ctx: TenantSessionContext): void {
  if (!canManageCatalogContext(ctx)) {
    throw new PermissionDeniedError(ctx.memberRole, "canManageCatalog");
  }
}

export async function writeCatalogAuditLog(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
  params: {
    action: string;
    entityType: string;
    entityId: string;
    locationId?: string | null;
    metadata?: Prisma.InputJsonValue;
  },
): Promise<void> {
  await tx.auditLog.create({
    data: {
      id: createId(),
      organizationId: ctx.organization.id,
      locationId: params.locationId ?? ctx.location.id,
      actorUserId: ctx.actorUserId,
      actorEmployeeId: ctx.operator?.employeeId ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      metadata: params.metadata ?? {},
    },
  });
}

export function revalidateCatalogPaths(): void {
  revalidatePath("/app/menu");
  revalidatePath("/app");
  revalidatePath("/app/pedidos");
  revalidatePath("/app/mesas");
}

export function computeSnoozeEndsAt(
  duration: SnoozeDuration,
  timezone: string,
  now: Date = new Date(),
): Date | null {
  if (duration === "indefinite") return null;
  if (duration === "2h") return new Date(now.getTime() + 2 * 60 * 60 * 1000);
  const today = getTodayDateString(timezone, now);
  return getZonedDateRange(today, timezone).end;
}

export function parseBranchDateTime(
  value: string | null | undefined,
  timezone: string,
): Date | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(trimmed)) {
    const normalized = trimmed.length === 16 ? `${trimmed}:00` : trimmed;
    const wallAsUtc = new Date(`${normalized}Z`);
    if (Number.isNaN(wallAsUtc.getTime())) return null;
    const offset1 = getTimezoneOffsetMs(wallAsUtc, timezone);
    const d1 = new Date(wallAsUtc.getTime() - offset1);
    const offset2 = getTimezoneOffsetMs(d1, timezone);
    return new Date(wallAsUtc.getTime() - offset2);
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function isPrismaUniqueError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}
