"use server";

import {
  assertMemberPermission,
  createId,
  PermissionDeniedError,
  withTenantTransaction,
  type TenantTxClient,
} from "@dolphin/db";
import { requireTenantContext } from "@/lib/session";
import {
  detectImageType,
  IMAGE_MAX_BYTES,
  uploadedImageId,
  uploadedImagePath,
} from "@/lib/uploaded-image";

/** Generous for a menu with a photo per dish in several branches. */
const MAX_IMAGES_PER_RESTAURANT = 600;
/** A photo chosen in a form that was never saved stays this long. */
const UNUSED_IMAGE_MS = 24 * 60 * 60 * 1000;

/** Deletes the photos no page or dish shows any more. */
async function deleteUnusedImages(tx: TenantTxClient, organizationId: string): Promise<void> {
  const old = await tx.uploadedImage.findMany({
    where: { organizationId, createdAt: { lt: new Date(Date.now() - UNUSED_IMAGE_MS) } },
    select: { id: true },
  });
  if (old.length === 0) return;
  const [dishes, pages] = await Promise.all([
    tx.menuItem.findMany({
      where: { organizationId, imageUrl: { startsWith: uploadedImagePath("") } },
      select: { imageUrl: true },
    }),
    tx.storefrontConfig.findMany({
      where: { organizationId },
      select: { logoUrl: true, coverUrl: true },
    }),
  ]);
  const used = new Set(
    [...dishes.map((dish) => dish.imageUrl), ...pages.flatMap((page) => [page.logoUrl, page.coverUrl])]
      .map(uploadedImageId)
      .filter((id) => id !== null),
  );
  const unused = old.map((image) => image.id).filter((id) => !used.has(id));
  if (unused.length > 0) await tx.uploadedImage.deleteMany({ where: { id: { in: unused } } });
}

/** Saves a photo and answers with the address to show it. */
export async function uploadImageAction(
  formData: FormData,
): Promise<{ ok: true; data: { url: string } } | { ok: false; error: string }> {
  const file = formData.get("file");
  if (!(file instanceof Blob) || file.size === 0) {
    return { ok: false, error: "No recibimos la foto" };
  }
  if (file.size > IMAGE_MAX_BYTES) return { ok: false, error: "La foto es muy pesada" };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const contentType = detectImageType(bytes);
  if (!contentType) return { ok: false, error: "Usa una foto JPG, PNG o WebP" };

  const ctx = await requireTenantContext();
  try {
    assertMemberPermission(ctx.memberRole, "canManageCatalog");
  } catch (err) {
    if (err instanceof PermissionDeniedError) {
      return { ok: false, error: "No tienes permiso para subir fotos" };
    }
    throw err;
  }

  try {
    return await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const organizationId = ctx.organization.id;
      await deleteUnusedImages(tx, organizationId);
      const count = await tx.uploadedImage.count({ where: { organizationId } });
      if (count >= MAX_IMAGES_PER_RESTAURANT) {
        return { ok: false as const, error: "Ya llegaste al límite de fotos" };
      }
      const id = createId();
      await tx.uploadedImage.create({ data: { id, organizationId, contentType, bytes } });
      return { ok: true as const, data: { url: uploadedImagePath(id) } };
    });
  } catch {
    return { ok: false, error: "No pudimos guardar la foto" };
  }
}
