import type { FloorPlanTableDto } from "./types";

/**
 * Grid layout for the spatial floor plan.
 *
 * Every table occupies one cell of a uniform grid, so tiles always have the
 * same size, the same gap and can never overlap, whatever content they show.
 * Stored `posX` / `posY` (pixels) are snapped to the nearest cell, which keeps
 * the layout of existing restaurants (and the demo seed) intact while fixing
 * hand-placed coordinates that were not aligned or that collided.
 */

/** Tile footprint, in canvas pixels. A round table is a TILE_H circle centred in its cell. */
export const TILE_W = 192;
export const TILE_H = 148;
/** Empty space between neighbouring tiles. */
export const TILE_GAP = 28;
/** Distance between the origin of two adjacent cells. */
export const CELL_W = TILE_W + TILE_GAP;
export const CELL_H = TILE_H + TILE_GAP;
/** Stored coordinates of cell (0, 0). Matches the default seed / "Nueva mesa" origin. */
export const ORIGIN_X = 60;
export const ORIGIN_Y = 60;
/** Last usable cell, bounded by the `posX` / `posY` limits of the layout schema. */
export const MAX_COL = 9;
export const MAX_ROW = 7;
/** Breathing room around the grid (room for the corner chips / buttons). */
export const CANVAS_PAD = 12;

export interface GridCell {
  col: number;
  row: number;
}

export interface PlacedTable extends GridCell {
  tableId: string;
  /** Top-left corner of the tile inside the canvas. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** True when the stored position had to be moved to resolve a collision. */
  displaced: boolean;
}

export interface FloorLayout {
  placed: PlacedTable[];
  byId: Map<string, PlacedTable>;
  /** Occupied cells, keyed `col:row`. */
  occupied: Map<string, PlacedTable>;
  /** Visible cell range (inclusive). */
  minCol: number;
  maxCol: number;
  minRow: number;
  maxRow: number;
  canvasWidth: number;
  canvasHeight: number;
}

export function cellKey(col: number, row: number): string {
  return `${col}:${row}`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function snapToCell(posX: number, posY: number): GridCell {
  return {
    col: clamp(Math.round((posX - ORIGIN_X) / CELL_W), 0, MAX_COL),
    row: clamp(Math.round((posY - ORIGIN_Y) / CELL_H), 0, MAX_ROW),
  };
}

/** Stored coordinates for a cell. Always an exact grid position. */
export function cellToPosition(col: number, row: number): { posX: number; posY: number } {
  return { posX: ORIGIN_X + col * CELL_W, posY: ORIGIN_Y + row * CELL_H };
}

export function isInsideGrid(col: number, row: number): boolean {
  return col >= 0 && col <= MAX_COL && row >= 0 && row <= MAX_ROW;
}

type LayoutInput = Pick<FloorPlanTableDto, "id" | "posX" | "posY" | "shape">;

/**
 * Places every table on its own cell.
 *
 * `showEmptyEdges` (edit mode) keeps the grid anchored at (0, 0) and adds one
 * spare column and row, so tables can be moved to a free cell without the
 * canvas re-cropping underneath the user. Otherwise the canvas hugs the tables.
 */
export function layoutFloor(
  tables: readonly LayoutInput[],
  options: { showEmptyEdges?: boolean } = {},
): FloorLayout {
  const wanted = tables
    .map((t) => ({ table: t, ...snapToCell(t.posX, t.posY) }))
    .sort(
      (a, b) =>
        a.row - b.row ||
        a.col - b.col ||
        a.table.posY - b.table.posY ||
        a.table.posX - b.table.posX ||
        a.table.id.localeCompare(b.table.id),
    );

  const occupied = new Map<string, PlacedTable>();
  const placed: PlacedTable[] = [];

  for (const entry of wanted) {
    let { col, row } = entry;
    let guard = (MAX_COL + 1) * (MAX_ROW + 1);
    // Collision: take the next free cell in reading order.
    while (occupied.has(cellKey(col, row)) && guard-- > 0) {
      col += 1;
      if (col > MAX_COL) {
        col = 0;
        row = row >= MAX_ROW ? 0 : row + 1;
      }
    }
    const isCircle = entry.table.shape === "circle";
    const width = isCircle ? TILE_H : TILE_W;
    const result: PlacedTable = {
      tableId: entry.table.id,
      col,
      row,
      x: 0,
      y: 0,
      width,
      height: TILE_H,
      displaced: col !== entry.col || row !== entry.row,
    };
    occupied.set(cellKey(col, row), result);
    placed.push(result);
  }

  let minCol = 0;
  let minRow = 0;
  let maxCol = 0;
  let maxRow = 0;
  if (placed.length > 0) {
    maxCol = Math.max(...placed.map((p) => p.col));
    maxRow = Math.max(...placed.map((p) => p.row));
    if (!options.showEmptyEdges) {
      minCol = Math.min(...placed.map((p) => p.col));
      minRow = Math.min(...placed.map((p) => p.row));
    }
  }
  if (options.showEmptyEdges) {
    maxCol = Math.min(MAX_COL, maxCol + 1);
    maxRow = Math.min(MAX_ROW, maxRow + 1);
  }

  const cols = maxCol - minCol + 1;
  const rows = maxRow - minRow + 1;
  const byId = new Map<string, PlacedTable>();
  for (const p of placed) {
    const cellX = CANVAS_PAD + (p.col - minCol) * CELL_W;
    const cellY = CANVAS_PAD + (p.row - minRow) * CELL_H;
    p.x = cellX + (TILE_W - p.width) / 2;
    p.y = cellY;
    byId.set(p.tableId, p);
  }

  return {
    placed,
    byId,
    occupied,
    minCol,
    maxCol,
    minRow,
    maxRow,
    canvasWidth: CANVAS_PAD * 2 + cols * TILE_W + (cols - 1) * TILE_GAP,
    canvasHeight: CANVAS_PAD * 2 + rows * TILE_H + (rows - 1) * TILE_GAP,
  };
}

/** The visible cell under a point of the canvas, where a dragged table would land. */
export function cellAtPoint(layout: FloorLayout, x: number, y: number): GridCell {
  return {
    col: clamp(
      layout.minCol + Math.round((x - CANVAS_PAD - TILE_W / 2) / CELL_W),
      layout.minCol,
      layout.maxCol,
    ),
    row: clamp(
      layout.minRow + Math.round((y - CANVAS_PAD - TILE_H / 2) / CELL_H),
      layout.minRow,
      layout.maxRow,
    ),
  };
}

/** The same arrangement without the empty rows and columns, for narrow screens. */
export function compactLayout(layout: FloorLayout): { cols: number; byId: Map<string, GridCell> } {
  const order = (values: number[]) => [...new Set(values)].sort((a, b) => a - b);
  const cols = order(layout.placed.map((p) => p.col));
  const rows = order(layout.placed.map((p) => p.row));
  return {
    cols: cols.length,
    byId: new Map(
      layout.placed.map((p) => [
        p.tableId,
        { col: cols.indexOf(p.col), row: rows.indexOf(p.row) },
      ]),
    ),
  };
}

/** Top-left pixel of a grid cell inside the canvas of `layout` (the free places of the editor). */
export function cellOrigin(layout: FloorLayout, col: number, row: number): { x: number; y: number } {
  return {
    x: CANVAS_PAD + (col - layout.minCol) * CELL_W,
    y: CANVAS_PAD + (row - layout.minRow) * CELL_H,
  };
}

/** Tables side by side that a phone shows as they are in the room. */
export const PHONE_COLS = 3;

/**
 * Where a new table goes: the first free place next to the others, in reading
 * order. The room only gets wider than it is once every row is full.
 */
export function firstFreeCell(tables: readonly LayoutInput[]): GridCell {
  const { occupied, maxCol } = layoutFloor(tables);
  for (const lastCol of [Math.max(maxCol, PHONE_COLS - 1), MAX_COL]) {
    for (let row = 0; row <= MAX_ROW; row += 1) {
      for (let col = 0; col <= lastCol; col += 1) {
        if (!occupied.has(cellKey(col, row))) return { col, row };
      }
    }
  }
  return { col: MAX_COL, row: MAX_ROW };
}
