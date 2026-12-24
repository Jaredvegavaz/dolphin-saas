"use server";

import { createId, withTenantTransaction } from "@dolphin/db";
import {
  toggleMenuItemActiveSchema,
  upsertMenuItemSchema,
  type ToggleMenuItemActiveInput,
  type UpsertMenuItemInput,
} from "@/schemas/catalog";
import {
  authorizeCatalogAction,
  isPrismaUniqueError,
  revalidateCatalogPaths,
  writeCatalogAuditLog,
  type CatalogActionResult,
} from "./catalog-shared";
import {
  assignKitchenStation,
  isKitchenNotFoundError,
  KITCHEN_NOT_FOUND_MESSAGE,
} from "./kitchen-routes";

export async function upsertMenuItemAction(
  rawInput: UpsertMenuItemInput,
): Promise<CatalogActionResult<{ menuItemId: string }>> {
  const parsed = upsertMenuItemSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa los datos del platillo" };
  }

  const auth = await authorizeCatalogAction("manage");
  if (!auth.ok) return auth;
  const { ctx } = auth;

  const data = parsed.data;
  const uniqueTaxIds = Array.from(new Set(data.taxIds));
  const uniqueModifierGroupIds = Array.from(new Set(data.modifierGroupIds));

  try {
    const saved = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      if (data.categoryId) {
        const category = await tx.menuCategory.findFirst({
          where: { id: data.categoryId },
          select: { id: true },
        });
        if (!category) throw new Error("CATEGORY_NOT_FOUND");
      }

      if (uniqueTaxIds.length > 0) {
        const foundTaxes = await tx.tax.count({ where: { id: { in: uniqueTaxIds } } });
        if (foundTaxes !== uniqueTaxIds.length) throw new Error("INVALID_TAXES");
      }

      if (uniqueModifierGroupIds.length > 0) {
        const foundGroups = await tx.modifierGroup.count({ where: { id: { in: uniqueModifierGroupIds } } });
        if (foundGroups !== uniqueModifierGroupIds.length) throw new Error("INVALID_MODIFIERS");
      }

      const comboComponentIds = Array.from(
        new Set(data.comboGroups.flatMap((g) => g.items.map((i) => i.itemId))),
      );
      if (comboComponentIds.length > 0) {
        const foundItems = await tx.menuItem.count({ where: { id: { in: comboComponentIds } } });
        if (foundItems !== comboComponentIds.length) throw new Error("INVALID_COMBO_ITEMS");
      }

      const itemFields = {
        categoryId: data.categoryId,
        name: data.name,
        description: data.description,
        sku: data.sku,
        barcode: data.barcode,
        imageUrl: data.imageUrl,
        itemType: data.itemType,
        basePriceCents: data.basePriceCents,
        costCents: data.costCents,
        prepTimeMinutes: data.prepTimeMinutes,
        hasMedicalAllergyWarning: data.hasMedicalAllergyWarning,
        allergenTags: data.allergenTags,
        availableInPos: data.availableInPos,
        availableInSelfOrder: data.availableInSelfOrder,
        isFavorite: data.isFavorite,
        isActive: data.isActive,
        sequence: data.sequence,
        satClaveProdServ: data.satClaveProdServ,
        satClaveUnidad: data.satClaveUnidad,
      };

      const itemRecord = data.id
        ? await tx.menuItem.update({ where: { id: data.id }, data: itemFields, select: { id: true } })
        : await tx.menuItem.create({
            data: { id: createId(), organizationId: ctx.organization.id, locationId: null, ...itemFields },
            select: { id: true },
          });

      const menuItemId = itemRecord.id;

      await tx.menuItemTax.deleteMany({ where: { menuItemId } });
      if (uniqueTaxIds.length > 0) {
        await tx.menuItemTax.createMany({
          data: uniqueTaxIds.map((taxId) => ({
            id: createId(),
            organizationId: ctx.organization.id,
            menuItemId,
            taxId,
          })),
        });
      }

      await tx.menuItemModifierGroup.deleteMany({ where: { menuItemId } });
      if (uniqueModifierGroupIds.length > 0) {
        await tx.menuItemModifierGroup.createMany({
          data: uniqueModifierGroupIds.map((modifierGroupId, idx) => ({
            id: createId(),
            organizationId: ctx.organization.id,
            menuItemId,
            modifierGroupId,
            sequence: (idx + 1) * 10,
          })),
        });
      }

      const existingVariants = await tx.menuItemVariant.findMany({ where: { menuItemId }, select: { id: true } });
      const existingVariantIds = new Set(existingVariants.map((v) => v.id));
      const keptVariantIds = data.variants.map((v) => v.id).filter((id): id is string => Boolean(id && existingVariantIds.has(id)));

      await tx.menuItemVariant.deleteMany({
        where: { menuItemId, ...(keptVariantIds.length > 0 ? { id: { notIn: keptVariantIds } } : {}) },
      });

      for (const variant of data.variants) {
        if (variant.id && existingVariantIds.has(variant.id)) {
          await tx.menuItemVariant.update({
            where: { id: variant.id },
            data: { name: variant.name, sku: variant.sku, barcode: variant.barcode, priceCents: variant.priceCents, isActive: variant.isActive },
          });
        } else {
          await tx.menuItemVariant.create({
            data: {
              id: createId(),
              organizationId: ctx.organization.id,
              menuItemId,
              name: variant.name,
              sku: variant.sku,
              barcode: variant.barcode,
              priceCents: variant.priceCents,
              isActive: variant.isActive,
            },
          });
        }
      }

      if (data.itemType === "COMBO") {
        const existingGroups = await tx.comboGroup.findMany({ where: { menuItemId }, select: { id: true } });
        const existingGroupIds = new Set(existingGroups.map((g) => g.id));
        const keptGroupIds = data.comboGroups.map((g) => g.id).filter((id): id is string => Boolean(id && existingGroupIds.has(id)));

        await tx.comboGroup.deleteMany({
          where: { menuItemId, ...(keptGroupIds.length > 0 ? { id: { notIn: keptGroupIds } } : {}) },
        });

        for (const [idx, group] of data.comboGroups.entries()) {
          const groupFields = {
            name: group.name,
            basePriceCents: group.basePriceCents,
            qtyFree: group.qtyFree,
            qtyMax: group.qtyMax,
            isUpsell: group.isUpsell,
            sequence: group.sequence ?? (idx + 1) * 10,
          };
          const groupRecord =
            group.id && existingGroupIds.has(group.id)
              ? await tx.comboGroup.update({ where: { id: group.id }, data: groupFields, select: { id: true } })
              : await tx.comboGroup.create({
                  data: { id: createId(), organizationId: ctx.organization.id, menuItemId, ...groupFields },
                  select: { id: true },
                });

          await tx.comboItem.deleteMany({ where: { comboGroupId: groupRecord.id } });
          await tx.comboItem.createMany({
            data: group.items.map((ci) => ({
              id: createId(),
              organizationId: ctx.organization.id,
              comboGroupId: groupRecord.id,
              itemId: ci.itemId,
              extraPriceCents: ci.extraPriceCents,
            })),
          });
        }
      } else {
        await tx.comboGroup.deleteMany({ where: { menuItemId } });
      }

      if (data.kitchenStationId !== undefined) {
        await assignKitchenStation(tx, ctx, { menuItemId }, data.kitchenStationId);
      }

      await writeCatalogAuditLog(tx, ctx, {
        action: data.id ? "catalog.item_updated" : "catalog.item_created",
        entityType: "MenuItem",
        entityId: menuItemId,
        metadata: { name: data.name, itemType: data.itemType, basePriceCents: data.basePriceCents },
      });

      return itemRecord;
    });

    revalidateCatalogPaths();
    return { ok: true, data: { menuItemId: saved.id } };
  } catch (error) {
    if (isPrismaUniqueError(error)) {
      return { ok: false, error: "El SKU del platillo o de alguna variante ya está en uso" };
    }
    if (isKitchenNotFoundError(error)) {
      return { ok: false, error: KITCHEN_NOT_FOUND_MESSAGE };
    }
    if (error instanceof Error && error.message === "CATEGORY_NOT_FOUND") {
      return { ok: false, error: "La categoría seleccionada no existe" };
    }
    return { ok: false, error: "No pudimos guardar el platillo. Verifica los datos." };
  }
}

export async function toggleMenuItemActiveAction(
  rawInput: ToggleMenuItemActiveInput,
): Promise<CatalogActionResult<{ menuItemId: string; isActive: boolean }>> {
  const parsed = toggleMenuItemActiveSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Solicitud inválida" };
  }

  const auth = await authorizeCatalogAction("manage", "No tienes permisos para activar o desactivar platillos");
  if (!auth.ok) return auth;
  const { ctx } = auth;

  const { menuItemId, isActive } = parsed.data;
  try {
    const updated = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const item = await tx.menuItem.update({
        where: { id: menuItemId },
        data: { isActive },
        select: { id: true, name: true, isActive: true },
      });
      await writeCatalogAuditLog(tx, ctx, {
        action: isActive ? "catalog.item_activated" : "catalog.item_deactivated",
        entityType: "MenuItem",
        entityId: item.id,
        metadata: { name: item.name, isActive },
      });
      return item;
    });

    revalidateCatalogPaths();
    return { ok: true, data: { menuItemId: updated.id, isActive: updated.isActive } };
  } catch {
    return { ok: false, error: "No pudimos actualizar el estado del platillo" };
  }
}
