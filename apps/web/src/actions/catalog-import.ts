"use server";

import { createId, withTenantTransaction } from "@dolphin/db";
import { nameKey } from "@/lib/paste-table";
import { importMenuSchema, type ImportMenuInput } from "@/schemas/paste-import";
import {
  authorizeCatalogAction,
  revalidateCatalogPaths,
  writeCatalogAuditLog,
  type CatalogActionResult,
} from "./catalog-shared";

/** Adds a whole menu at once. Dishes already in the menu are left as they are. */
export async function importMenuAction(
  rawInput: ImportMenuInput,
): Promise<CatalogActionResult<{ created: number; skipped: number }>> {
  const parsed = importMenuSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa el menú pegado" };
  }
  const auth = await authorizeCatalogAction("manage");
  if (!auth.ok) return auth;
  const { ctx } = auth;
  const organizationId = ctx.organization.id;

  try {
    const result = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const [items, categories, iva] = await Promise.all([
        tx.menuItem.findMany({ select: { name: true } }),
        tx.menuCategory.findMany({ select: { id: true, name: true, sequence: true } }),
        tx.tax.findFirst({ where: { code: "IVA_16", isActive: true }, select: { id: true } }),
      ]);
      const known = new Set(items.map((item) => nameKey(item.name)));
      const dishes = parsed.data.dishes.filter((dish) => !known.has(nameKey(dish.name)));

      const categoryIds = new Map(categories.map((row) => [nameKey(row.name), row.id]));
      let sequence = Math.max(0, ...categories.map((row) => row.sequence));
      const newCategories = [];
      for (const { category } of dishes) {
        if (!category || categoryIds.has(nameKey(category))) continue;
        const id = createId();
        categoryIds.set(nameKey(category), id);
        sequence = Math.min(sequence + 10, 9999);
        newCategories.push({ id, organizationId, name: category, sequence });
      }
      await tx.menuCategory.createMany({ data: newCategories });

      const rows = dishes.map((dish, index) => ({
        id: createId(),
        organizationId,
        categoryId: dish.category ? categoryIds.get(nameKey(dish.category))! : null,
        name: dish.name,
        description: dish.description,
        basePriceCents: dish.priceCents,
        sequence: (index + 1) * 10,
      }));
      await tx.menuItem.createMany({ data: rows });
      if (iva) {
        await tx.menuItemTax.createMany({
          data: rows.map((row) => ({
            id: createId(),
            organizationId,
            menuItemId: row.id,
            taxId: iva.id,
          })),
        });
      }
      if (rows.length > 0) {
        await writeCatalogAuditLog(tx, ctx, {
          action: "catalog.menu_imported",
          entityType: "MenuItem",
          entityId: rows[0]!.id,
          metadata: { dishes: rows.length, categories: newCategories.length },
        });
      }
      return { created: rows.length, skipped: parsed.data.dishes.length - rows.length };
    });

    revalidateCatalogPaths();
    return { ok: true, data: result };
  } catch {
    return { ok: false, error: "No pudimos agregar el menú. No se guardó nada." };
  }
}
