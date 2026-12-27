"use server";

import { revalidatePath } from "next/cache";
import {
  assertMemberPermission,
  createId,
  PermissionDeniedError,
  Prisma,
  withTenantTransaction,
} from "@dolphin/db";
import type { AdminStorefrontConfigDto, StorefrontActionResult } from "@/components/storefront/types";
import { requireTenantContext, type TenantSessionContext } from "@/lib/session";
import { uploadedImageId } from "@/lib/uploaded-image";
import {
  storefrontBrandSchema,
  storefrontSlugSchema,
  type StorefrontBrandInput,
} from "@/schemas/storefront";
import {
  ensureStorefrontConfig,
  findSlugLocation,
  toAdminStorefrontDto,
} from "./storefront-config-helpers";

type SavedStorefront = StorefrontActionResult<{ storefront: AdminStorefrontConfigDto }>;

const NO_PERMISSION = "No tienes permiso para cambiar tu página";
const SLUG_TAKEN = "Ese enlace ya está ocupado. Prueba con otro.";
/** Old links that keep working, newest first. */
const MAX_OLD_SLUGS = 10;

async function requireStorefrontManager(): Promise<TenantSessionContext | null> {
  const ctx = await requireTenantContext();
  try {
    assertMemberPermission(ctx.memberRole, "canManageCatalog");
    return ctx;
  } catch (err) {
    if (err instanceof PermissionDeniedError) return null;
    throw err;
  }
}

/** Saves how the page looks: name, colour, photos, texts and ways to reach the restaurant. */
export async function updateStorefrontBrandAction(
  rawInput: StorefrontBrandInput,
): Promise<SavedStorefront> {
  const parsed = storefrontBrandSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa los datos de tu página" };
  }
  const ctx = await requireStorefrontManager();
  if (!ctx) return { ok: false, error: NO_PERMISSION };

  const imageIds = [parsed.data.logoUrl, parsed.data.coverUrl]
    .map(uploadedImageId)
    .filter((id) => id !== null);
  try {
    const saved = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const own = await tx.uploadedImage.count({
        where: { organizationId: ctx.organization.id, id: { in: imageIds } },
      });
      if (own < new Set(imageIds).size) return null;
      const current = await ensureStorefrontConfig(tx, ctx);
      const updated = await tx.storefrontConfig.update({
        where: { id: current.id },
        data: parsed.data,
      });
      await tx.auditLog.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          actorUserId: ctx.actorUserId,
          actorEmployeeId: ctx.operator?.employeeId ?? null,
          action: "storefront.brand_updated",
          entityType: "StorefrontConfig",
          entityId: updated.id,
          metadata: { brandColor: updated.brandColor, displayName: updated.displayName },
        },
      });
      return updated;
    });
    if (!saved) return { ok: false, error: "Vuelve a subir la foto" };
    revalidatePath("/app/configuracion");
    revalidatePath(`/r/${saved.slug}`);
    return { ok: true, data: { storefront: toAdminStorefrontDto(saved, true) } };
  } catch {
    return { ok: false, error: "No pudimos guardar tu página" };
  }
}

/** Whether a link is free, to say so while it is being typed. */
export async function checkStorefrontSlugAction(
  rawSlug: string,
): Promise<StorefrontActionResult<{ available: boolean }>> {
  const parsed = storefrontSlugSchema.safeParse(rawSlug);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Ese enlace no se puede usar" };
  }
  const ctx = await requireStorefrontManager();
  if (!ctx) return { ok: false, error: NO_PERMISSION };
  const owner = await findSlugLocation(parsed.data);
  return { ok: true, data: { available: owner === null || owner === ctx.location.id } };
}

/** Changes the link of the page. The one it had keeps working, and so do the printed codes. */
export async function changeStorefrontSlugAction(rawSlug: string): Promise<SavedStorefront> {
  const parsed = storefrontSlugSchema.safeParse(rawSlug);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Ese enlace no se puede usar" };
  }
  const ctx = await requireStorefrontManager();
  if (!ctx) return { ok: false, error: NO_PERMISSION };
  const slug = parsed.data;
  const owner = await findSlugLocation(slug);
  if (owner && owner !== ctx.location.id) return { ok: false, error: SLUG_TAKEN };

  const branch = { organizationId: ctx.organization.id, locationId: ctx.location.id };
  try {
    const saved = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const current = await ensureStorefrontConfig(tx, ctx);
      if (current.slug === slug) return current;
      await tx.storefrontSlugAlias.deleteMany({ where: { ...branch, slug } });
      await tx.storefrontSlugAlias.create({ data: { id: createId(), ...branch, slug: current.slug } });
      const oldest = await tx.storefrontSlugAlias.findMany({
        where: branch,
        orderBy: { createdAt: "desc" },
        skip: MAX_OLD_SLUGS,
        select: { slug: true },
      });
      await tx.storefrontSlugAlias.deleteMany({
        where: { ...branch, slug: { in: oldest.map((alias) => alias.slug) } },
      });
      const updated = await tx.storefrontConfig.update({ where: { id: current.id }, data: { slug } });
      await tx.auditLog.create({
        data: {
          id: createId(),
          ...branch,
          actorUserId: ctx.actorUserId,
          actorEmployeeId: ctx.operator?.employeeId ?? null,
          action: "storefront.link_changed",
          entityType: "StorefrontConfig",
          entityId: updated.id,
          metadata: { from: current.slug, to: slug },
        },
      });
      return updated;
    });
    revalidatePath("/app/configuracion");
    return { ok: true, data: { storefront: toAdminStorefrontDto(saved, true) } };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { ok: false, error: SLUG_TAKEN };
    }
    return { ok: false, error: "No pudimos cambiar el enlace" };
  }
}
