"use server";

import { createId, withTenantTransaction } from "@dolphin/db";
import {
  deleteModifierGroupSchema,
  upsertModifierGroupSchema,
  type DeleteModifierGroupInput,
  type UpsertModifierGroupInput,
} from "@/schemas/catalog";
import {
  authorizeCatalogAction,
  revalidateCatalogPaths,
  writeCatalogAuditLog,
  type CatalogActionResult,
} from "./catalog-shared";

export async function upsertModifierGroupAction(
  rawInput: UpsertModifierGroupInput,
): Promise<CatalogActionResult<{ modifierGroupId: string }>> {
  const parsed = upsertModifierGroupSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa los modificadores" };
  }

  const auth = await authorizeCatalogAction("manage", "No tienes permisos para administrar modificadores");
  if (!auth.ok) return auth;
  const { ctx } = auth;

  const data = parsed.data;
  try {
    const saved = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const groupFields = {
        name: data.name,
        selectionType: data.selectionType,
        minSelect: data.minSelect,
        maxSelect: data.maxSelect,
        isRequired: data.isRequired,
        sequence: data.sequence,
      };

      const group = data.id
        ? await tx.modifierGroup.update({ where: { id: data.id }, data: groupFields, select: { id: true } })
        : await tx.modifierGroup.create({
            data: { id: createId(), organizationId: ctx.organization.id, ...groupFields },
            select: { id: true },
          });

      const existingOptions = await tx.modifierOption.findMany({
        where: { modifierGroupId: group.id },
        select: { id: true },
      });
      const existingIds = new Set(existingOptions.map((o) => o.id));

      const keyToId = new Map<string, string>();
      const plannedOptions = data.options.map((opt, idx) => {
        const isExisting = Boolean(opt.id && existingIds.has(opt.id));
        const finalId = isExisting && opt.id ? opt.id : createId();
        keyToId.set(opt.clientKey, finalId);
        return { ...opt, finalId, isExisting, sequence: opt.sequence ?? (idx + 1) * 10 };
      });

      const keptIds = plannedOptions.filter((o) => o.isExisting).map((o) => o.finalId);
      await tx.modifierOption.deleteMany({
        where: { modifierGroupId: group.id, ...(keptIds.length > 0 ? { id: { notIn: keptIds } } : {}) },
      });

      for (const opt of plannedOptions) {
        const excludedOptionIds = Array.from(
          new Set(
            opt.excludedKeys
              .map((key) => keyToId.get(key))
              .filter((id): id is string => Boolean(id && id !== opt.finalId)),
          ),
        );

        if (opt.isExisting) {
          await tx.modifierOption.update({
            where: { id: opt.finalId },
            data: {
              name: opt.name,
              priceExtraCents: opt.priceExtraCents,
              excludedOptionIds,
              sequence: opt.sequence,
              isActive: opt.isActive,
            },
          });
        } else {
          await tx.modifierOption.create({
            data: {
              id: opt.finalId,
              organizationId: ctx.organization.id,
              modifierGroupId: group.id,
              name: opt.name,
              priceExtraCents: opt.priceExtraCents,
              excludedOptionIds,
              sequence: opt.sequence,
              isActive: opt.isActive,
            },
          });
        }
      }

      await writeCatalogAuditLog(tx, ctx, {
        action: data.id ? "catalog.modifier_group_updated" : "catalog.modifier_group_created",
        entityType: "ModifierGroup",
        entityId: group.id,
        metadata: {
          name: data.name,
          selectionType: data.selectionType,
          optionCount: plannedOptions.length,
        },
      });

      return group;
    });

    revalidateCatalogPaths();
    return { ok: true, data: { modifierGroupId: saved.id } };
  } catch {
    return { ok: false, error: "No pudimos guardar el grupo de modificadores" };
  }
}

export async function deleteModifierGroupAction(
  rawInput: DeleteModifierGroupInput,
): Promise<CatalogActionResult<{ modifierGroupId: string }>> {
  const parsed = deleteModifierGroupSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Grupo requerido" };
  }

  const auth = await authorizeCatalogAction("manage", "No tienes permisos para eliminar modificadores");
  if (!auth.ok) return auth;
  const { ctx } = auth;

  const { modifierGroupId } = parsed.data;
  try {
    await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const group = await tx.modifierGroup.delete({
        where: { id: modifierGroupId },
        select: { id: true, name: true },
      });

      await writeCatalogAuditLog(tx, ctx, {
        action: "catalog.modifier_group_deleted",
        entityType: "ModifierGroup",
        entityId: group.id,
        metadata: { name: group.name },
      });
    });

    revalidateCatalogPaths();
    return { ok: true, data: { modifierGroupId } };
  } catch {
    return { ok: false, error: "No pudimos eliminar el grupo de modificadores" };
  }
}
