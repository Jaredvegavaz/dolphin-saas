"use client";

import { useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { GlassPanel, cn } from "@dolphin/ui";
import {
  TILE_H,
  TILE_W,
  cellAtPoint,
  cellKey,
  cellOrigin,
  isInsideGrid,
  layoutFloor,
  type GridCell,
  type PlacedTable,
} from "./floor-layout";
import type { FloorPlanTableDto } from "./types";
import { useFitScale } from "./use-fit-scale";

/** On a phone three tables fit side by side; a wider room scrolls sideways. */
const MIN_EDITOR_SCALE = 0.46;
const NARROW_SCALE = 0.7;
/** A finger always moves a little: below this it is a tap. */
const DRAG_START_PX = 8;

const ARROW_STEPS: Record<string, readonly [number, number] | undefined> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

interface DragState {
  tableId: string;
  dx: number;
  dy: number;
  target: GridCell;
}

/**
 * The room as it is, to put each table in its place: drag it with a finger or
 * the mouse, tap it and then tap a free place, or use the arrow keys.
 */
export function FloorPlanEditor({
  tables,
  onMove,
}: {
  tables: readonly FloorPlanTableDto[];
  onMove: (tableId: string, to: GridCell) => void;
}) {
  const layout = useMemo(() => layoutFloor(tables, { showEmptyEdges: true }), [tables]);
  const { ref, scale } = useFitScale(layout.canvasWidth, MIN_EDITOR_SCALE);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const startRef = useRef<{ pointerId: number; x: number; y: number; moved: boolean } | null>(null);
  const hintId = useId();

  const selected = tables.find((table) => table.id === selectedId) ?? null;
  const freeCells: GridCell[] = [];
  for (let row = layout.minRow; row <= layout.maxRow; row += 1) {
    for (let col = layout.minCol; col <= layout.maxCol; col += 1) {
      if (!layout.occupied.has(cellKey(col, row))) freeCells.push({ col, row });
    }
  }

  function box(x: number, y: number, width: number, height: number) {
    return { left: x * scale, top: y * scale, width: width * scale, height: height * scale };
  }

  function dragAt(placed: PlacedTable, event: PointerEvent, start: { x: number; y: number }): DragState {
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    const centerX = placed.x + placed.width / 2 + dx / scale;
    const centerY = placed.y + placed.height / 2 + dy / scale;
    return { tableId: placed.tableId, dx, dy, target: cellAtPoint(layout, centerX, centerY) };
  }

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return;
    startRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: PointerEvent<HTMLButtonElement>, placed: PlacedTable) {
    const start = startRef.current;
    if (!start || start.pointerId !== event.pointerId) return;
    const distance = Math.hypot(event.clientX - start.x, event.clientY - start.y);
    if (!start.moved && distance < DRAG_START_PX) return;
    start.moved = true;
    setDrag(dragAt(placed, event, start));
  }

  function handlePointerUp(event: PointerEvent<HTMLButtonElement>, placed: PlacedTable) {
    const start = startRef.current;
    if (!start?.moved || start.pointerId !== event.pointerId) return;
    const { target } = dragAt(placed, event, start);
    setDrag(null);
    setSelectedId(null);
    if (target.col !== placed.col || target.row !== placed.row) onMove(placed.tableId, target);
  }

  function handleTap(tableId: string) {
    // The browser also reports a tap when a drag ends.
    if (startRef.current?.moved) {
      startRef.current = null;
      return;
    }
    setSelectedId((current) => (current === tableId ? null : tableId));
  }

  function handleKeyDown(event: KeyboardEvent, placed: PlacedTable) {
    if (event.key === "Escape") setSelectedId(null);
    const step = ARROW_STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    const to = { col: placed.col + step[0], row: placed.row + step[1] };
    if (isInsideGrid(to.col, to.row)) onMove(placed.tableId, to);
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Two lines on a phone, so the room does not jump when the text gets shorter. */}
      <p
        id={hintId}
        role="status"
        className="text-sm text-[var(--ink-secondary)] max-sm:min-h-[2lh]"
      >
        {selected
          ? `Toca el lugar donde va ${selected.name}.`
          : "Arrastra cada mesa a su lugar, o tócala y luego toca dónde va."}
      </p>
      <GlassPanel plane={1} radius="window" className="p-2 md:p-4 lg:p-6">
        <div ref={ref} className="overflow-x-auto md:min-h-[380px]">
          <div
            className="relative mx-auto"
            style={{ width: layout.canvasWidth * scale, height: layout.canvasHeight * scale }}
          >
            {freeCells.map(({ col, row }) => {
              const origin = cellOrigin(layout, col, row);
              const style = box(origin.x, origin.y, TILE_W, TILE_H);
              const isTarget = drag?.target.col === col && drag.target.row === row;
              const className = cn(
                "absolute flex items-center justify-center rounded-[var(--radius-card)] border border-dashed text-sm font-medium",
                isTarget || selected
                  ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]"
                  : "border-[var(--border-control)] opacity-60",
              );
              return selected && !drag ? (
                <button
                  key={cellKey(col, row)}
                  type="button"
                  style={style}
                  className={cn(className, "spatial-focus-ring cursor-pointer")}
                  aria-label={`Poner ${selected.name} en la fila ${row + 1}, lugar ${col + 1}`}
                  onClick={() => {
                    setSelectedId(null);
                    onMove(selected.id, { col, row });
                  }}
                >
                  Aquí
                </button>
              ) : (
                <div key={cellKey(col, row)} aria-hidden="true" style={style} className={className} />
              );
            })}

            {tables.map((table) => {
              const placed = layout.byId.get(table.id);
              if (!placed) return null;
              const isDragged = drag?.tableId === table.id;
              const isSwap =
                !isDragged && drag?.target.col === placed.col && drag.target.row === placed.row;
              // A round table is too small for its name on a phone: there it takes its whole place.
              const isNarrow = scale < NARROW_SCALE;
              const cell = cellOrigin(layout, placed.col, placed.row);
              const position = box(
                isNarrow ? cell.x : placed.x,
                placed.y,
                isNarrow ? TILE_W : placed.width,
                placed.height,
              );
              return (
                <button
                  key={table.id}
                  type="button"
                  aria-pressed={selectedId === table.id}
                  aria-describedby={hintId}
                  style={
                    isDragged
                      ? { ...position, left: position.left + drag.dx, top: position.top + drag.dy }
                      : position
                  }
                  className={cn(
                    // Dragging a table must not scroll the page under the finger.
                    "spatial-focus-ring absolute flex touch-none flex-col items-center justify-center overflow-hidden bg-[var(--glass-plane-2)] px-1.5 text-center select-none [-webkit-touch-callout:none]",
                    table.shape === "circle" ? "rounded-full" : "rounded-[var(--radius-card)]",
                    isDragged
                      ? "z-20 cursor-grabbing shadow-[var(--elevation-3)]"
                      : "cursor-grab transition-[left,top] duration-150 ease-[var(--ease-out)] motion-reduce:transition-none",
                    isDragged || isSwap || selectedId === table.id
                      ? "outline-2 outline-[var(--accent-primary)]"
                      : "outline-1 outline-[var(--border-control)]",
                  )}
                  onPointerDown={handlePointerDown}
                  onPointerMove={(event) => handlePointerMove(event, placed)}
                  onPointerUp={(event) => handlePointerUp(event, placed)}
                  onPointerCancel={() => {
                    startRef.current = null;
                    setDrag(null);
                  }}
                  onClick={() => handleTap(table.id)}
                  onKeyDown={(event) => handleKeyDown(event, placed)}
                >
                  <span className="max-w-full truncate text-base leading-tight font-semibold text-[var(--ink-primary)]">
                    {table.name}
                  </span>
                  <span className="max-w-full truncate text-xs text-[var(--ink-muted)]">
                    {table.seats === 1 ? "1 lugar" : `${table.seats} lugares`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </GlassPanel>
    </div>
  );
}
