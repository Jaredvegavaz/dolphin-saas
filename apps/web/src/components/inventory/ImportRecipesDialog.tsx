"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@dolphin/ui";
import { importRecipesAction } from "@/actions/inventory-import";
import { PasteImportDialog, type PastePreview } from "@/components/screen/PasteImportDialog";
import { nameKey } from "@/lib/paste-table";
import { parseRecipePaste, type PastedRecipe } from "@/lib/recipe-paste";
import type { MenuItemChoiceDto, RecipeDto } from "./types";

const EXAMPLE = `Tacos al pastor\tCarne de cerdo\t120\tg
Tacos al pastor\tTortilla\t3\tpieza
Tacos al pastor\tPiña\t30\tg`;

/** Many recipes in one go. Ingredients that do not exist yet are created. */
export function ImportRecipesDialog({
  open,
  menuItems,
  recipes,
  onClose,
}: {
  open: boolean;
  menuItems: readonly MenuItemChoiceDto[];
  recipes: readonly RecipeDto[];
  onClose: () => void;
}) {
  const router = useRouter();
  const read = useCallback(
    (text: string): PastePreview<PastedRecipe[]> => {
      const pasted = parseRecipePaste(text);
      const dishIds = new Map(menuItems.map((dish) => [nameKey(dish.name), dish.id]));
      const written = new Set(recipes.filter((row) => row.isActive).map((row) => row.menuItemId));
      const problems = [...pasted.problems];
      const ready = pasted.recipes.filter((recipe) => {
        const dishId = dishIds.get(nameKey(recipe.dish));
        if (!dishId) problems.push(`${recipe.dish}: no está en tu menú`);
        else if (written.has(dishId)) problems.push(`${recipe.dish}: ya tiene receta`);
        else return true;
        return false;
      });
      return {
        rows: ready.map((recipe) => ({
          id: recipe.dish,
          title: recipe.dish,
          detail: recipe.lines
            .map((line) => `${line.ingredient} ${line.qty} ${line.unit}`)
            .join(", "),
        })),
        problems,
        payload: ready,
      };
    },
    [menuItems, recipes],
  );

  async function save(ready: PastedRecipe[]): Promise<string | null> {
    const res = await importRecipesAction({ recipes: ready });
    if (!res.ok) return res.error;
    router.refresh();
    const { created, skipped } = res.data;
    if (created > 0) {
      toast.success(created === 1 ? "Se agregó 1 receta" : `Se agregaron ${created} recetas`);
    }
    if (skipped.length > 0) return `No se agregaron: ${skipped.join("; ")}`;
    onClose();
    return null;
  }

  return (
    <PasteImportDialog
      open={open}
      title="Pegar recetas desde Excel"
      description="Una línea por ingrediente: platillo, ingrediente, cantidad y unidad. Los ingredientes que no existan se crean, y su costo aparece cuando registres su primera compra."
      fieldLabel="Tus recetas"
      example={EXAMPLE}
      read={read}
      saveLabel={(count) => (count === 1 ? "Agregar 1 receta" : `Agregar ${count} recetas`)}
      onSave={save}
      onClose={onClose}
    />
  );
}
