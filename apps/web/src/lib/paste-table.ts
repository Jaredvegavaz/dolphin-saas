/** Same dish or ingredient, however it was typed: "Limón " and "limon" match. */
export function nameKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function splitCells(line: string, separator: string): string[] {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i]!;
    // The comma of "1,200" belongs to the number.
    const insideNumber =
      separator === "," && /\d$/.test(line.slice(0, i)) && /^\d{3}(?!\d)/.test(line.slice(i + 1));
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else quoted = !quoted;
    } else if (char === separator && !quoted && !insideNumber) {
      cells.push(cell);
      cell = "";
    } else cell += char;
  }
  return [...cells, cell].map((value) => value.replace(/\s+/g, " ").trim());
}

export interface PastedRow {
  /** Counted from 1, as the person sees it. */
  lineNumber: number;
  cells: string[];
}

/** Reads what Excel, Google Sheets or a CSV file leave when copied. Empty lines are dropped. */
export function readPastedRows(text: string): PastedRow[] {
  const separator = text.includes("\t") ? "\t" : text.includes(";") ? ";" : ",";
  return text
    .split(/\r?\n/)
    .map((line, index) => ({ lineNumber: index + 1, cells: splitCells(line, separator) }))
    .filter((row) => row.cells.some(Boolean));
}

/** Where each column is, when the first row names them; null when it already is data. */
export function readHeader<Column extends string>(
  row: PastedRow | undefined,
  columns: Record<Column, RegExp>,
  required: NoInfer<Column>,
): Partial<Record<Column, number>> | null {
  if (!row) return null;
  const found: Partial<Record<Column, number>> = {};
  for (const column of Object.keys(columns) as Column[]) {
    const index = row.cells.findIndex((cell) => columns[column].test(nameKey(cell)));
    if (index >= 0) found[column] = index;
  }
  return found[required] === undefined || Object.keys(found).length < 2 ? null : found;
}
