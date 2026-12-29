import type { RecipeMode } from "@dolphin/db";
import { computeLiveRecipePreview, formatQty } from "./inventory-utils";
import type { RecipeEditorSeed } from "./RecipeEditorPanel";
import type { InventoryItemDto, MenuItemChoiceDto, RecipeDto, UomDto } from "./types";

export const TARGET_FOOD_COST_PCT = 30;

type StatusVariant = "available" | "warning" | "danger" | "neutral";

export function getFoodCostStatus(
  pct: number,
  targetPct: number = TARGET_FOOD_COST_PCT,
): { variant: StatusVariant; label: string } {
  if (pct <= targetPct) return { variant: "available", label: "Saludable" };
  if (pct <= targetPct + 5) return { variant: "warning", label: "Revisar costo" };
  return { variant: "danger", label: "Costo alto" };
}

export type RecipeFilter = "all" | "dishes" | "preps" | "review" | "missing";

export interface RecipeRow {
  key: string;
  title: string;
  kind: "dish" | "prep";
  recipe: RecipeDto | null;
  dish: MenuItemChoiceDto | null;
  prepItem: InventoryItemDto | null;
  costCents: number | null;
  /** Some ingredient has never been bought, so the cost is not the real one yet. */
  lacksCost: boolean;
  priceCents: number | null;
  foodCostPct: number | null;
  status: { variant: StatusVariant; label: string };
}

const MISSING_STATUS = { variant: "neutral", label: "Sin receta" } as const;
const VARIANT_ORDER: Record<StatusVariant, number> = {
  danger: 0,
  warning: 1,
  available: 2,
  neutral: 3,
};

/** Every dish and preparation, with its recipe cost or "Sin receta". */
export function buildRecipeRows(data: {
  recipes: readonly RecipeDto[];
  items: readonly InventoryItemDto[];
  menuItems: readonly MenuItemChoiceDto[];
  uoms: readonly UomDto[];
}): RecipeRow[] {
  const activeItems = data.items.filter((item) => item.isActive);
  const dishById = new Map(data.menuItems.map((dish) => [dish.id, dish]));

  const withRecipe = data.recipes.map((recipe): RecipeRow => {
    const isDish = recipe.mode === "BACKFLUSH_ON_SALE";
    const priceCents =
      isDish && recipe.menuItemId
        ? (dishById.get(recipe.menuItemId)?.basePriceCents ?? recipe.menuItemPriceCents)
        : null;
    const { costing } = computeLiveRecipePreview({
      editingRecipeId: recipe.id,
      mode: recipe.mode,
      menuItemId: recipe.menuItemId ?? "",
      outputInventoryItemId: recipe.outputInventoryItemId ?? "",
      outputQty: recipe.outputQty,
      outputUomId: recipe.outputUomId,
      batchYieldPct: recipe.batchYieldPct,
      sellingPriceCents: priceCents ?? 0,
      lines: recipe.lines.map((line) => ({ ...line, clientKey: line.id })),
      activeItems,
      recipes: data.recipes,
      uoms: data.uoms,
    });
    const itemById = new Map(activeItems.map((item) => [item.id, item]));
    const lacksCost = recipe.lines.some((line) => {
      const item = itemById.get(line.componentItemId);
      return item !== undefined && !item.isPrepBatch && item.avgUnitCostCents === 0;
    });
    const foodCostPct = costing && !lacksCost && priceCents ? costing.foodCostPct.toNumber() : null;
    return {
      key: `recipe:${recipe.id}`,
      title: recipe.menuItemName ?? recipe.outputInventoryItemName ?? recipe.name,
      kind: isDish ? "dish" : "prep",
      recipe,
      dish: null,
      prepItem: null,
      costCents: costing?.totalCostCents ?? null,
      lacksCost,
      priceCents,
      foodCostPct,
      status: !costing
        ? { variant: "warning", label: "Revisar receta" }
        : lacksCost
          ? { variant: "warning", label: "Falta un costo" }
          : foodCostPct !== null
            ? getFoodCostStatus(foodCostPct)
            : { variant: "available", label: "Lista" },
    };
  });

  const linkedDishes = new Set(data.recipes.map((recipe) => recipe.menuItemId));
  const linkedPreps = new Set(data.recipes.map((recipe) => recipe.outputInventoryItemId));
  const missing: RecipeRow[] = [
    ...data.menuItems
      .filter((dish) => !linkedDishes.has(dish.id))
      .map((dish): RecipeRow => ({
        key: `dish:${dish.id}`,
        title: dish.name,
        kind: "dish",
        recipe: null,
        dish,
        prepItem: null,
        costCents: null,
        lacksCost: false,
        priceCents: dish.basePriceCents,
        foodCostPct: null,
        status: MISSING_STATUS,
      })),
    ...activeItems
      .filter((item) => item.isPrepBatch && !linkedPreps.has(item.id))
      .map((prepItem): RecipeRow => ({
        key: `prep:${prepItem.id}`,
        title: prepItem.name,
        kind: "prep",
        recipe: null,
        dish: null,
        prepItem,
        costCents: null,
        lacksCost: false,
        priceCents: null,
        foodCostPct: null,
        status: MISSING_STATUS,
      })),
  ];

  return [...withRecipe, ...missing].sort(
    (a, b) =>
      VARIANT_ORDER[a.status.variant] - VARIANT_ORDER[b.status.variant] ||
      a.title.localeCompare(b.title, "es-MX"),
  );
}

export function filterRecipeRows(
  rows: readonly RecipeRow[],
  filter: RecipeFilter,
  search: string,
): RecipeRow[] {
  const needle = search.trim().toLowerCase();
  return rows.filter((row) => {
    if (filter === "dishes" && row.kind !== "dish") return false;
    if (filter === "preps" && row.kind !== "prep") return false;
    if (filter === "missing" && row.recipe) return false;
    if (filter === "review" && !["warning", "danger"].includes(row.status.variant)) return false;
    if (!needle) return true;
    return [row.title, row.recipe?.name, row.dish?.sku, row.prepItem?.sku]
      .join(" ")
      .toLowerCase()
      .includes(needle);
  });
}

function seedFromRecipe(recipe: RecipeDto): RecipeEditorSeed {
  return {
    recipeId: recipe.id,
    mode: recipe.mode,
    name: recipe.name,
    menuItemId: recipe.menuItemId ?? "",
    outputInventoryItemId: recipe.outputInventoryItemId ?? "",
    outputQty: formatQty(recipe.outputQty, 2),
    outputUomId: recipe.outputUomId,
    batchYieldPct: formatQty(recipe.batchYieldPct, 2),
    prepMinutes: String(recipe.prepMinutes),
    notes: recipe.notes ?? "",
    lines: recipe.lines.map((line) => ({
      clientKey: line.id,
      id: line.id,
      componentItemId: line.componentItemId,
      netQty: formatQty(line.netQty, 4),
      yieldPct: formatQty(line.yieldPct, 2),
      uomId: line.uomId,
      isOptional: line.isOptional,
    })),
  };
}

/** Starting values for the editor: an existing recipe, a dish or prep without one, or blank. */
export function buildRecipeSeed(
  row: RecipeRow | null,
  uoms: readonly UomDto[],
): RecipeEditorSeed {
  if (row?.recipe) return seedFromRecipe(row.recipe);

  const prepItem = row?.prepItem ?? null;
  const mode: RecipeMode = prepItem ? "BATCH_PREP" : "BACKFLUSH_ON_SALE";
  const pieceId = uoms.find((uom) => uom.symbol === "pieza")?.id ?? uoms[0]?.id ?? "";
  return {
    mode,
    name: "",
    menuItemId: row?.dish?.id ?? "",
    outputInventoryItemId: prepItem?.id ?? "",
    outputQty: "1",
    outputUomId: prepItem?.stockUomId ?? pieceId,
    batchYieldPct: "100",
    prepMinutes: prepItem ? "20" : "8",
    notes: "",
    lines: [
      {
        clientKey: "new-0",
        componentItemId: "",
        netQty: "",
        yieldPct: "100",
        uomId: "",
        isOptional: false,
      },
    ],
  };
}
