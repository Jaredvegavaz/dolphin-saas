import { toCentsFromPesos } from "@dolphin/domain";
import { nameKey, readHeader, readPastedRows, type PastedRow } from "./paste-table";

export interface PastedDish {
  name: string;
  priceCents: number;
  category: string | null;
  description: string | null;
}

export interface MenuPaste {
  dishes: PastedDish[];
  /** Lines that could not be used and why, ready to show. */
  problems: string[];
}

const PRICE = /^\$?\s*(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?\s*(?:mxn|pesos)?$/i;
/** "Tacos al pastor ..... $85", all in one cell. */
const NAME_AND_PRICE = /^(.*?[^\s.\-–:$])[\s.\-–:]+\$?\s*(\d[\d,]*(?:\.\d{1,2})?)$/;

const COLUMNS = {
  name: /^(platillo|nombre|producto|articulo|concepto)/,
  price: /^precio/,
  category: /^(categoria|seccion|tipo|grupo)/,
  description: /^(descripcion|detalle|ingredientes)/,
};

function readPrice(cell: string): number | null {
  if (!PRICE.test(cell)) return null;
  return toCentsFromPesos(Number.parseFloat(cell.replace(/[^\d.]/g, "")));
}

function isPrice(cell: string): boolean {
  return PRICE.test(cell);
}

/** Without names on top, two texts before the price are "category, dish" only if the first repeats. */
function startsWithCategory(rows: readonly PastedRow[]): boolean {
  const firsts = rows
    .filter(({ cells }) => cells.findIndex(isPrice) >= 2)
    .map(({ cells }) => nameKey(cells[0]!));
  return firsts.length > 1 && new Set(firsts).size < firsts.length;
}

function readLoose(cells: readonly string[], categoryFirst: boolean) {
  const priceIndex = cells.findIndex((cell, index) => index > 0 && isPrice(cell));
  if (priceIndex < 0) {
    const texts = cells.filter(Boolean);
    const single = texts.length === 1 ? NAME_AND_PRICE.exec(texts[0]!) : null;
    return single
      ? { name: single[1]!, price: single[2]!, category: "", description: "" }
      : { name: texts[0] ?? "", price: "", category: "", description: texts.slice(1).join(" ") };
  }
  const before = cells.slice(0, priceIndex);
  const after = cells.slice(priceIndex + 1).filter(Boolean);
  const price = cells[priceIndex]!;
  if (categoryFirst && before.length >= 2) {
    return { category: before[0]!, name: before[1]!, price, description: after[0] ?? "" };
  }
  return {
    name: before[0] ?? "",
    price,
    category: after[0] ?? "",
    description: before[1] || after[1] || "",
  };
}

/**
 * Turns a pasted menu into dishes. A line with only a text is the category of what follows, the
 * way a printed menu is written.
 */
export function parseMenuPaste(text: string): MenuPaste {
  const rows = readPastedRows(text);
  const header = readHeader(rows[0], COLUMNS, "price");
  const data = header ? rows.slice(1) : rows;
  const categoryFirst = !header && startsWithCategory(data);
  const dishes: PastedDish[] = [];
  const problems: string[] = [];
  const seen = new Set<string>();
  let current: string | null = null;
  let emptyHeading: PastedRow | null = null;

  const closeHeading = () => {
    if (emptyHeading) {
      problems.push(
        `Línea ${emptyHeading.lineNumber}: "${emptyHeading.cells.find(Boolean)}" no tiene precio`,
      );
    }
    emptyHeading = null;
  };

  for (const row of data) {
    const cellAt = (index: number | undefined) =>
      index === undefined ? "" : (row.cells[index] ?? "");
    const fields = header
      ? {
          name: cellAt(header.name ?? 0),
          price: cellAt(header.price),
          category: cellAt(header.category),
          description: cellAt(header.description),
        }
      : readLoose(row.cells, categoryFirst);

    if (!fields.price && row.cells.filter(Boolean).length === 1) {
      closeHeading();
      current = row.cells.find(Boolean)!.replace(/:$/, "");
      emptyHeading = row;
      continue;
    }
    const priceCents = readPrice(fields.price);
    if (fields.name.length < 2 || fields.name.length > 120) {
      problems.push(`Línea ${row.lineNumber}: falta el nombre del platillo`);
      continue;
    }
    if (priceCents === null) {
      problems.push(`Línea ${row.lineNumber}: "${fields.name}" no tiene un precio que se entienda`);
      continue;
    }
    if (fields.category) current = fields.category;
    emptyHeading = null;
    const key = `${nameKey(fields.name)}|${nameKey(current ?? "")}`;
    if (seen.has(key)) {
      problems.push(`Línea ${row.lineNumber}: "${fields.name}" está repetido`);
      continue;
    }
    seen.add(key);
    dishes.push({
      name: fields.name,
      priceCents,
      category: current?.slice(0, 80) ?? null,
      description: fields.description.slice(0, 500) || null,
    });
  }
  closeHeading();
  return { dishes, problems };
}
