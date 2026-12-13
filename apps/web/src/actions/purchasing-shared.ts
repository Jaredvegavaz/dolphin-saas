import { revalidatePath } from "next/cache";
import {
  createId,
  hasMemberPermission,
  hasPosPermission,
  Prisma,
  StorageZoneUsage,
  type TenantTxClient,
  type UomDimension,
} from "@dolphin/db";
import type { ItemUomAlias, ItemUomContext, UomDefinition } from "@dolphin/domain";
import { requireTenantContext, type TenantSessionContext } from "@/lib/session";

export type PurchasingActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export function canManagePurchasingContext(ctx: TenantSessionContext): boolean {
  if (hasMemberPermission(ctx.memberRole, "canManageCatalog")) {
    return true;
  }
  return Boolean(
    ctx.operator && hasPosPermission(ctx.operator.posRole, "canManageCatalog"),
  );
}

export function canReceiveGoodsContext(ctx: TenantSessionContext): boolean {
  if (canManagePurchasingContext(ctx)) {
    return true;
  }
  if (ctx.memberRole === "kitchen") {
    return true;
  }
  return ctx.operator?.posRole === "KITCHEN";
}

export async function authorizePurchasingAction(
  mode: "manage" | "receive" = "manage",
  deniedMessage?: string,
): Promise<
  | { ok: true; ctx: TenantSessionContext }
  | { ok: false; error: string }
> {
  const ctx = await requireTenantContext();
  const allowed =
    mode === "receive"
      ? canReceiveGoodsContext(ctx)
      : canManagePurchasingContext(ctx);
  if (!allowed) {
    return {
      ok: false,
      error:
        deniedMessage ??
        (mode === "receive"
          ? "No tienes permisos para recibir mercancía en esta sucursal"
          : "No tienes permisos para gestionar compras y proveedores"),
    };
  }
  return { ok: true, ctx };
}

export async function writePurchasingAuditLog(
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
      locationId: params.locationId === undefined ? ctx.location.id : params.locationId,
      actorUserId: ctx.actorUserId,
      actorEmployeeId: ctx.operator?.employeeId ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      metadata: params.metadata ?? {},
    },
  });
}

export function revalidatePurchasingPaths(): void {
  revalidatePath("/app/compras");
  revalidatePath("/app/inventario");
  revalidatePath("/app");
}

export function isPrismaUniqueError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

export interface DbUomLike {
  id: string;
  symbol: string;
  name: string;
  dimension: UomDimension;
  absoluteFactor: Prisma.Decimal | string | number;
}

export interface DbAliasLike {
  id: string;
  uom: DbUomLike;
  customToStock: Prisma.Decimal | null;
}

export function toUomDefinition(uom: DbUomLike): UomDefinition {
  return {
    id: uom.id,
    code: uom.symbol,
    name: uom.name,
    categoryId: uom.dimension,
    absoluteFactor: uom.absoluteFactor.toString(),
    isConvertible: true,
  };
}

export function toItemUomContext(
  stockUom: DbUomLike,
  aliases: readonly DbAliasLike[],
): ItemUomContext {
  const mappedAliases: ItemUomAlias[] = [];
  for (const alias of aliases) {
    if (alias.customToStock && Number(alias.customToStock.toString()) > 0) {
      mappedAliases.push({
        id: alias.id,
        uom: toUomDefinition(alias.uom),
        customToStock: alias.customToStock.toString(),
      });
    }
  }
  return {
    stockUom: toUomDefinition(stockUom),
    aliases: mappedAliases,
  };
}

export async function generateNextOrderNumber(
  tx: TenantTxClient,
  organizationId: string,
  now: Date = new Date(),
): Promise<string> {
  const year = now.getUTCFullYear();
  const prefix = `OC-${year}-`;
  const existing = await tx.purchaseOrder.findMany({
    where: {
      organizationId,
      orderNumber: { startsWith: prefix },
    },
    orderBy: { orderNumber: "desc" },
    take: 25,
    select: { orderNumber: true },
  });

  let maxSeq = 0;
  for (const row of existing) {
    const suffix = row.orderNumber.slice(prefix.length);
    const parsed = Number.parseInt(suffix, 10);
    if (Number.isFinite(parsed) && parsed > maxSeq) {
      maxSeq = parsed;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, "0")}`;
}

export async function generateNextReceiptNumber(
  tx: TenantTxClient,
  organizationId: string,
  now: Date = new Date(),
): Promise<string> {
  const year = now.getUTCFullYear();
  const prefix = `REC-${year}-`;
  const existing = await tx.goodsReceipt.findMany({
    where: {
      organizationId,
      receiptNumber: { startsWith: prefix },
    },
    orderBy: { receiptNumber: "desc" },
    take: 25,
    select: { receiptNumber: true },
  });

  let maxSeq = 0;
  for (const row of existing) {
    const suffix = row.receiptNumber.slice(prefix.length);
    const parsed = Number.parseInt(suffix, 10);
    if (Number.isFinite(parsed) && parsed > maxSeq) {
      maxSeq = parsed;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, "0")}`;
}

export async function ensureVendorStorageZone(
  tx: TenantTxClient,
  ctx: TenantSessionContext,
): Promise<{ id: string; name: string }> {
  const existing = await tx.storageZone.findFirst({
    where: {
      locationId: ctx.location.id,
      usage: StorageZoneUsage.VENDOR,
      isActive: true,
    },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true },
  });
  if (existing) return existing;

  return tx.storageZone.upsert({
    where: {
      organizationId_locationId_name: {
        organizationId: ctx.organization.id,
        locationId: ctx.location.id,
        name: "Proveedor",
      },
    },
    update: {
      usage: StorageZoneUsage.VENDOR,
      isActive: true,
    },
    create: {
      id: createId(),
      organizationId: ctx.organization.id,
      locationId: ctx.location.id,
      name: "Proveedor",
      usage: StorageZoneUsage.VENDOR,
      isDefaultStock: false,
      isActive: true,
    },
    select: { id: true, name: true },
  });
}

export function parseExpectedDateInput(
  raw: string | null | undefined,
): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
