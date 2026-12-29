"use server";

import { createId, withTenantTransaction } from "@dolphin/db";
import { nameKey } from "@/lib/paste-table";
import { STOCK_UNIT } from "@/lib/recipe-paste";
import { importRecipesSchema, type ImportRecipesInput } from "@/schemas/paste-import";
import { upsertRecipeAction } from "./inventory-recipes";
import {
  authorizeInventoryAction,
  ensureBranchInventoryBootstrap,
  revalidateInventoryPaths,
  writeInventoryAuditLog,
  type InventoryActionResult,
} from "./inventory-shared";

export interface RecipeImportResult {
  created: number;
  newIngredients: number;
  /** Recipes left out, each with its reason. */
  skipped: string[];
}

/** Writes many recipes at once and adds the ingredients that did not exist yet. */
export async function importRecipesAction(
  rawInput: ImportRecipesInput,
): Promise<InventoryActionResult<RecipeImportResult>> {
  const parsed = importRecipesSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa las recetas pegadas" };
  }
  const auth = await authorizeInventoryAction("manage");
  if (!auth.ok) return auth;
  const { ctx } = auth;

  try {
    const { ready, skipped, uomIds, itemIds, newIngredients } = await withTenantTransaction(
      ctx.tenantCtx,
      async (tx) => {
        await ensureBranchInventoryBootstrap(tx, ctx);
        const [dishes, items, uoms] = await Promise.all([
          tx.menuItem.findMany({
            select: { id: true, name: true, recipes: { where: { isActive: true }, select: { id: true } } },
          }),
          tx.inventoryItem.findMany({ where: { isActive: true }, select: { id: true, name: true } }),
          tx.unitOfMeasure.findMany({ where: { isActive: true }, select: { id: true, symbol: true } }),
        ]);
        const dishByKey = new Map(dishes.map((dish) => [nameKey(dish.name), dish]));
        const itemIds = new Map(items.map((item) => [nameKey(item.name), item.id]));
        const uomIds = new Map(uoms.map((uom) => [uom.symbol, uom.id]));

        const skipped: string[] = [];
        const ready = parsed.data.recipes.flatMap((recipe) => {
          const dish = dishByKey.get(nameKey(recipe.dish));
          if (!dish) skipped.push(`${recipe.dish}: no está en tu menú`);
          else if (dish.recipes.length > 0) skipped.push(`${recipe.dish}: ya tenía receta`);
          else return [{ ...recipe, menuItemId: dish.id }];
          return [];
        });

        const missing = [];
        for (const line of ready.flatMap((recipe) => recipe.lines)) {
          const uomId = uomIds.get(STOCK_UNIT[line.unit]);
          if (itemIds.has(nameKey(line.ingredient)) || !uomId) continue;
          const id = createId();
          itemIds.set(nameKey(line.ingredient), id);
          missing.push({
            id,
            organizationId: ctx.organization.id,
            name: line.ingredient,
            categoryName: "Ingredientes",
            stockUomId: uomId,
            purchaseUomId: uomId,
          });
        }
        if (missing.length > 0) {
          await tx.inventoryItem.createMany({ data: missing });
          await writeInventoryAuditLog(tx, ctx, {
            action: "inventory.ingredients_imported",
            entityType: "InventoryItem",
            entityId: missing[0]!.id,
            metadata: { count: missing.length },
          });
        }
        return { ready, skipped, uomIds, itemIds, newIngredients: missing.length };
      },
    );

    let created = 0;
    for (const recipe of ready) {
      const saved = await upsertRecipeAction({
        name: recipe.dish,
        mode: "BACKFLUSH_ON_SALE",
        menuItemId: recipe.menuItemId,
        outputQty: "1",
        outputUomId: uomIds.get("pieza") ?? "",
        lines: recipe.lines.map((line, index) => ({
          componentItemId: itemIds.get(nameKey(line.ingredient)) ?? "",
          netQty: line.qty,
          uomId: uomIds.get(line.unit) ?? "",
          sortOrder: (index + 1) * 10,
        })),
      });
      if (saved.ok) created += 1;
      else skipped.push(`${recipe.dish}: ${saved.error}`);
    }

    revalidateInventoryPaths();
    return { ok: true, data: { created, newIngredients, skipped } };
  } catch {
    return { ok: false, error: "No pudimos agregar las recetas. Intenta otra vez." };
  }
}
