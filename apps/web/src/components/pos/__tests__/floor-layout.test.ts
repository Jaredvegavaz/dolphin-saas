import { describe, expect, it } from "vitest";
import {
  CELL_H,
  CELL_W,
  MAX_COL,
  TILE_GAP,
  TILE_H,
  TILE_W,
  cellAtPoint,
  cellToPosition,
  compactLayout,
  firstFreeCell,
  layoutFloor,
  snapToCell,
} from "../floor-layout";

type T = { id: string; posX: number; posY: number; shape: "rect" | "circle" };
const t = (id: string, posX: number, posY: number, shape: T["shape"] = "rect"): T => ({
  id,
  posX,
  posY,
  shape,
});

// Positions of the "Salón Principal" demo seed (what production has today).
const SEED_SALON: T[] = [
  t("m1", 60, 60, "circle"),
  t("m2", 220, 60),
  t("m3", 400, 60),
  t("m4", 60, 240),
  t("m5", 280, 240),
  t("m6", 460, 240, "circle"),
];

describe("floor grid layout", () => {
  it("snaps the seeded hand-placed coordinates to a clean 3x2 grid", () => {
    const layout = layoutFloor(SEED_SALON);
    const cells = Object.fromEntries(layout.placed.map((p) => [p.tableId, [p.col, p.row]]));
    expect(cells).toEqual({
      m1: [0, 0],
      m2: [1, 0],
      m3: [2, 0],
      m4: [0, 1],
      m5: [1, 1],
      m6: [2, 1],
    });
    expect(layout.placed.every((p) => !p.displaced)).toBe(true);
  });

  it("never overlaps tiles and keeps the same gap between neighbours", () => {
    const layout = layoutFloor(SEED_SALON);
    for (const a of layout.placed) {
      for (const b of layout.placed) {
        if (a === b) continue;
        const overlapX = a.x < b.x + b.width && b.x < a.x + a.width;
        const overlapY = a.y < b.y + b.height && b.y < a.y + a.height;
        expect(overlapX && overlapY).toBe(false);
      }
    }
    const row0 = layout.placed.filter((p) => p.row === 0).sort((a, b) => a.col - b.col);
    // rect-to-rect distance is exactly the gap; the circle is centred in its cell
    expect(row0[2]!.x - (row0[1]!.x + row0[1]!.width)).toBe(TILE_GAP);
    expect(row0[1]!.x - row0[0]!.x).toBe(CELL_W - (TILE_W - TILE_H) / 2);
  });

  it("makes every tile the same height and centres circles in their cell", () => {
    const layout = layoutFloor(SEED_SALON);
    expect(new Set(layout.placed.map((p) => p.height))).toEqual(new Set([TILE_H]));
    const circle = layout.byId.get("m1")!;
    expect(circle.width).toBe(TILE_H);
    expect(circle.x).toBe(12 + (TILE_W - TILE_H) / 2);
  });

  it("moves colliding tables to the next free cell instead of stacking them", () => {
    const layout = layoutFloor([t("a", 60, 60), t("b", 62, 58), t("c", 70, 65)]);
    const cells = layout.placed.map((p) => `${p.col}:${p.row}`).sort();
    expect(new Set(cells).size).toBe(3);
    expect(layout.placed.filter((p) => p.displaced)).toHaveLength(2);
  });

  it("wraps to the next row when the row is full", () => {
    const row = Array.from({ length: MAX_COL + 2 }, (_, i) => t(`t${i}`, 60, 60));
    const layout = layoutFloor(row);
    expect(new Set(layout.placed.map((p) => `${p.col}:${p.row}`)).size).toBe(MAX_COL + 2);
    expect(layout.placed.some((p) => p.row === 1)).toBe(true);
  });

  it("crops the canvas to the tables in view mode and keeps the origin in edit mode", () => {
    const tables = [t("a", 60 + 2 * CELL_W, 60 + CELL_H), t("b", 60 + 3 * CELL_W, 60 + CELL_H)];
    const view = layoutFloor(tables);
    expect([view.minCol, view.maxCol, view.minRow, view.maxRow]).toEqual([2, 3, 1, 1]);
    expect(view.byId.get("a")!.x).toBe(12);
    const edit = layoutFloor(tables, { showEmptyEdges: true });
    expect([edit.minCol, edit.maxCol, edit.minRow, edit.maxRow]).toEqual([0, 4, 0, 2]);
    expect(edit.canvasWidth).toBeGreaterThan(view.canvasWidth);
  });

  it("sizes the canvas from the grid", () => {
    const layout = layoutFloor(SEED_SALON);
    expect(layout.canvasWidth).toBe(24 + 3 * TILE_W + 2 * TILE_GAP);
    expect(layout.canvasHeight).toBe(24 + 2 * TILE_H + TILE_GAP);
  });

  it("round-trips cells and stored coordinates", () => {
    for (const [col, row] of [[0, 0], [3, 2], [MAX_COL, 7]] as const) {
      const { posX, posY } = cellToPosition(col, row);
      expect(snapToCell(posX, posY)).toEqual({ col, row });
    }
    expect(cellToPosition(1, 1)).toEqual({ posX: 60 + CELL_W, posY: 60 + CELL_H });
  });

  it("clamps out-of-range coordinates", () => {
    expect(snapToCell(-500, -500)).toEqual({ col: 0, row: 0 });
    expect(snapToCell(99999, 99999)).toEqual({ col: MAX_COL, row: 7 });
  });

  it("puts a new table next to the others and widens the room only when it is full", () => {
    expect(firstFreeCell([])).toEqual({ col: 0, row: 0 });
    expect(firstFreeCell([t("a", 60, 60)])).toEqual({ col: 1, row: 0 });
    expect(firstFreeCell(SEED_SALON)).toEqual({ col: 0, row: 2 });
    const full = Array.from({ length: 24 }, (_, i) =>
      t(`t${i}`, 60 + (i % 3) * CELL_W, 60 + Math.floor(i / 3) * CELL_H),
    );
    expect(firstFreeCell(full)).toEqual({ col: 3, row: 0 });
  });

  it("handles an empty floor", () => {
    const layout = layoutFloor([]);
    expect(layout.placed).toEqual([]);
    expect(layout.canvasWidth).toBe(24 + TILE_W);
  });

  it("finds the place under a dragged table and never leaves the visible room", () => {
    const layout = layoutFloor(SEED_SALON, { showEmptyEdges: true });
    const m2 = layout.byId.get("m2")!;
    const center = { x: m2.x + m2.width / 2, y: m2.y + m2.height / 2 };
    expect(cellAtPoint(layout, center.x, center.y)).toEqual({ col: 1, row: 0 });
    expect(cellAtPoint(layout, center.x + CELL_W * 0.6, center.y)).toEqual({ col: 2, row: 0 });
    expect(cellAtPoint(layout, center.x, center.y + CELL_H * 0.4)).toEqual({ col: 1, row: 0 });
    expect(cellAtPoint(layout, -900, 9000)).toEqual({ col: 0, row: layout.maxRow });
  });

  it("drops empty rows and columns on narrow screens and keeps who is next to whom", () => {
    const layout = layoutFloor([
      t("a", 60, 60),
      t("b", 60 + 4 * CELL_W, 60),
      t("c", 60 + 4 * CELL_W, 60 + 3 * CELL_H),
    ]);
    const compact = compactLayout(layout);
    expect(compact.cols).toBe(2);
    expect(Object.fromEntries(compact.byId)).toEqual({
      a: { col: 0, row: 0 },
      b: { col: 1, row: 0 },
      c: { col: 1, row: 1 },
    });
  });
});
