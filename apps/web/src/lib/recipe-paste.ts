import { nameKey, readHeader, readPastedRows } from "./paste-table";

export interface PastedRecipeLine {
  ingredient: string;
  qty: string;
  /** One of the units every restaurant has. */
  unit: PasteUnit;
}

export interface PastedRecipe {
  dish: string;
  lines: PastedRecipeLine[];
}

export const PASTE_UNITS = ["g", "kg", "ml", "L", "pieza"] as const;
export type PasteUnit = (typeof PASTE_UNITS)[number];

/** How a new ingredient is kept in stock: nobody counts tomatoes in grams. */
export const STOCK_UNIT: Record<PasteUnit, PasteUnit> = {
  g: "kg",
  kg: "kg",
  ml: "L",
  L: "L",
  pieza: "pieza",
};

const UNIT_WORDS: Record<PasteUnit, RegExp> = {
  g: /^(g|gr|grs|gramos?)$/,
  kg: /^(kg|kgs|kilos?|kilogramos?)$/,
  ml: /^(ml|mililitros?)$/,
  L: /^(l|lt|lts|litros?)$/,
  pieza: /^(|pz|pza|pzs|pzas|piezas?|unidad|unidades)$/,
};

const COLUMNS = {
  dish: /^(platillo|receta|producto)/,
  ingredient: /^(ingrediente|insumo)/,
  qty: /^cantidad/,
  unit: /^(unidad|medida)/,
};

function readUnit(raw: string): PasteUnit | null {
  const word = nameKey(raw).replace(/\.$/, "");
  return PASTE_UNITS.find((unit) => UNIT_WORDS[unit].test(word)) ?? null;
}

/** Turns "dish, ingredient, quantity, unit" rows into recipes. The dish can be written once. */
export function parseRecipePaste(text: string): { recipes: PastedRecipe[]; problems: string[] } {
  const rows = readPastedRows(text);
  const header = readHeader(rows[0], COLUMNS, "ingredient");
  const at = { dish: 0, ingredient: 1, qty: 2, unit: 3, ...header };
  const recipes = new Map<string, PastedRecipe>();
  const problems: string[] = [];
  let dish = "";

  for (const row of header ? rows.slice(1) : rows) {
    dish = row.cells[at.dish] || dish;
    const ingredient = row.cells[at.ingredient] ?? "";
    // "200 g" in one cell is as common as two columns.
    const amount = /^(\d+(?:[.,]\d+)?)\s*(\D*)$/.exec(row.cells[at.qty] ?? "");
    const unit = readUnit(row.cells[at.unit] || amount?.[2] || "");
    const fail = (reason: string) => problems.push(`Línea ${row.lineNumber}: ${reason}`);

    if (!dish) fail("falta el platillo");
    else if (ingredient.length < 2) fail(`falta el ingrediente de "${dish}"`);
    else if (!amount || Number(amount[1]!.replace(",", ".")) <= 0) {
      fail(`"${ingredient}" no tiene una cantidad que se entienda`);
    } else if (!unit) fail(`no conocemos la unidad de "${ingredient}". Usa g, kg, ml, L o pieza`);
    else {
      const key = nameKey(dish);
      const recipe = recipes.get(key) ?? { dish, lines: [] };
      if (recipe.lines.some((line) => nameKey(line.ingredient) === nameKey(ingredient))) {
        fail(`"${ingredient}" está repetido en "${dish}"`);
        continue;
      }
      recipe.lines.push({ ingredient, qty: amount[1]!.replace(",", "."), unit });
      recipes.set(key, recipe);
    }
  }
  return { recipes: [...recipes.values()], problems };
}
