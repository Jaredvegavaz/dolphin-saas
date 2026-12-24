"use server";

import { createId, withTenantTransaction } from "@dolphin/db";
import {
  deleteCategorySchema,
  upsertCategorySchema,
  upsertCourseTemplateSchema,
  type DeleteCategoryInput,
  type UpsertCategoryInput,
  type UpsertCourseTemplateInput,
} from "@/schemas/catalog";
import {
  authorizeCatalogAction,
  revalidateCatalogPaths,
  writeCatalogAuditLog,
  type CatalogActionResult,
} from "./catalog-shared";
import {
  assignKitchenStation,
  isKitchenNotFoundError,
  KITCHEN_NOT_FOUND_MESSAGE,
} from "./kitchen-routes";

const DEFAULT_COURSE_TEMPLATES = [
  { name: "Entradas", sequence: 10 },
  { name: "Platos Fuertes", sequence: 20 },
  { name: "Postres", sequence: 30 },
] as const;

export async function upsertCategoryAction(
  rawInput: UpsertCategoryInput,
): Promise<CatalogActionResult<{ categoryId: string }>> {
  const parsed = upsertCategorySchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa los datos de la categoría" };
  }

  const auth = await authorizeCatalogAction("manage", "No tienes permisos para editar categorías");
  if (!auth.ok) return auth;
  const { ctx } = auth;

  const data = parsed.data;
  try {
    const saved = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      if (data.parentId) {
        const parent = await tx.menuCategory.findFirst({ where: { id: data.parentId }, select: { id: true } });
        if (!parent) throw new Error("PARENT_NOT_FOUND");
      }
      if (data.defaultCourseTemplateId) {
        const course = await tx.courseTemplate.findFirst({ where: { id: data.defaultCourseTemplateId }, select: { id: true } });
        if (!course) throw new Error("COURSE_NOT_FOUND");
      }

      const fields = {
        name: data.name,
        description: data.description,
        parentId: data.parentId,
        sequence: data.sequence,
        colorToken: data.colorToken,
        availableFromHour: data.availableFromHour,
        availableUntilHour: data.availableUntilHour,
        defaultCourseTemplateId: data.defaultCourseTemplateId,
        isActive: data.isActive,
      };

      const category = data.id
        ? await tx.menuCategory.update({ where: { id: data.id }, data: fields, select: { id: true } })
        : await tx.menuCategory.create({
            data: { id: createId(), organizationId: ctx.organization.id, locationId: null, ...fields },
            select: { id: true },
          });

      if (data.kitchenStationId !== undefined) {
        await assignKitchenStation(tx, ctx, { categoryId: category.id }, data.kitchenStationId);
      }

      await writeCatalogAuditLog(tx, ctx, {
        action: data.id ? "catalog.category_updated" : "catalog.category_created",
        entityType: "MenuCategory",
        entityId: category.id,
        metadata: {
          name: data.name,
          sequence: data.sequence,
          availableFromHour: data.availableFromHour,
          availableUntilHour: data.availableUntilHour,
        },
      });

      return category;
    });

    revalidateCatalogPaths();
    return { ok: true, data: { categoryId: saved.id } };
  } catch (error) {
    if (isKitchenNotFoundError(error)) {
      return { ok: false, error: KITCHEN_NOT_FOUND_MESSAGE };
    }
    if (error instanceof Error && error.message === "COURSE_NOT_FOUND") {
      return { ok: false, error: "El tiempo de servicio seleccionado no existe" };
    }
    return { ok: false, error: "No pudimos guardar la categoría" };
  }
}

export async function deleteCategoryAction(
  rawInput: DeleteCategoryInput,
): Promise<CatalogActionResult<{ categoryId: string }>> {
  const parsed = deleteCategorySchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Categoría requerida" };
  }

  const auth = await authorizeCatalogAction("manage", "No tienes permisos para eliminar categorías");
  if (!auth.ok) return auth;
  const { ctx } = auth;

  const { categoryId } = parsed.data;
  try {
    await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const itemCount = await tx.menuItem.count({ where: { categoryId } });
      if (itemCount > 0) throw new Error(`HAS_ITEMS:${itemCount}`);

      const category = await tx.menuCategory.delete({
        where: { id: categoryId },
        select: { id: true, name: true },
      });

      await writeCatalogAuditLog(tx, ctx, {
        action: "catalog.category_deleted",
        entityType: "MenuCategory",
        entityId: category.id,
        metadata: { name: category.name },
      });
    });

    revalidateCatalogPaths();
    return { ok: true, data: { categoryId } };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("HAS_ITEMS:")) {
      const count = error.message.split(":")[1] ?? "1";
      return { ok: false, error: `Reasigna los ${count} platillos antes de eliminar la categoría` };
    }
    return { ok: false, error: "No pudimos eliminar la categoría" };
  }
}

export async function ensureDefaultCourseTemplatesAction(): Promise<
  CatalogActionResult<{ createdCount: number }>
> {
  const auth = await authorizeCatalogAction("manage", "No tienes permisos para crear tiempos de servicio");
  if (!auth.ok) return auth;
  const { ctx } = auth;

  try {
    const createdCount = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const existing = await tx.courseTemplate.findMany({ select: { name: true } });
      const existingNames = new Set(existing.map((c) => c.name.toLowerCase()));
      let inserted = 0;

      for (const tpl of DEFAULT_COURSE_TEMPLATES) {
        if (existingNames.has(tpl.name.toLowerCase())) continue;
        const created = await tx.courseTemplate.create({
          data: {
            id: createId(),
            organizationId: ctx.organization.id,
            locationId: null,
            name: tpl.name,
            sequence: tpl.sequence,
          },
          select: { id: true },
        });
        await writeCatalogAuditLog(tx, ctx, {
          action: "catalog.course_template_created",
          entityType: "CourseTemplate",
          entityId: created.id,
          metadata: { name: tpl.name, sequence: tpl.sequence },
        });
        inserted += 1;
      }
      return inserted;
    });

    revalidateCatalogPaths();
    return { ok: true, data: { createdCount } };
  } catch {
    return { ok: false, error: "No pudimos crear los tiempos de servicio base" };
  }
}

export async function upsertCourseTemplateAction(
  rawInput: UpsertCourseTemplateInput,
): Promise<CatalogActionResult<{ courseTemplateId: string }>> {
  const parsed = upsertCourseTemplateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa el tiempo de servicio" };
  }

  const auth = await authorizeCatalogAction("manage", "No tienes permisos para editar tiempos de servicio");
  if (!auth.ok) return auth;
  const { ctx } = auth;

  const data = parsed.data;
  try {
    const saved = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const course = data.id
        ? await tx.courseTemplate.update({
            where: { id: data.id },
            data: { name: data.name, sequence: data.sequence },
            select: { id: true },
          })
        : await tx.courseTemplate.create({
            data: {
              id: createId(),
              organizationId: ctx.organization.id,
              locationId: null,
              name: data.name,
              sequence: data.sequence,
            },
            select: { id: true },
          });

      await writeCatalogAuditLog(tx, ctx, {
        action: data.id ? "catalog.course_template_updated" : "catalog.course_template_created",
        entityType: "CourseTemplate",
        entityId: course.id,
        metadata: { name: data.name, sequence: data.sequence },
      });

      return course;
    });

    revalidateCatalogPaths();
    return { ok: true, data: { courseTemplateId: saved.id } };
  } catch {
    return { ok: false, error: "No pudimos guardar el tiempo de servicio" };
  }
}
