"use client";

import { useMemo, useState } from "react";
import { History } from "lucide-react";
import type { StockMoveKind } from "@dolphin/db";
import {
  EmptyState,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@dolphin/ui";
import { ListToolbar } from "@/components/screen/ListToolbar";
import { StockMoveList } from "./StockMoveList";
import type { InventoryItemDto, StockMoveDto } from "./types";

export type MoveKindFilter = "ALL" | StockMoveKind;

interface KardexDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: InventoryItemDto | null;
  initialKind: MoveKindFilter;
  moves: StockMoveDto[];
  timezone: string;
}

const KIND_FILTER_OPTIONS: ReadonlyArray<{ value: MoveKindFilter; label: string }> = [
  { value: "ALL", label: "Todos" },
  { value: "RECEIPT", label: "Compras" },
  { value: "POS_BACKFLUSH", label: "Ventas" },
  { value: "WASTE", label: "Mermas" },
  { value: "COUNT_ADJUST", label: "Conteos" },
  { value: "PREP_CONSUME", label: "Usado en preparaciones" },
  { value: "PREP_PRODUCE", label: "Preparaciones hechas" },
];

export function KardexDrawer({
  open,
  onOpenChange,
  item,
  initialKind,
  moves,
  timezone,
}: KardexDrawerProps) {
  const [kind, setKind] = useState<MoveKindFilter>(initialKind);

  const filteredMoves = useMemo(
    () =>
      moves.filter(
        (move) => (!item || move.itemId === item.id) && (kind === "ALL" || move.kind === kind),
      ),
    [item, kind, moves],
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="max-w-2xl">
        <SheetHeader>
          <SheetTitle>{item ? `Movimientos de ${item.name}` : "Movimientos"}</SheetTitle>
          <SheetDescription>
            Lo último que entró y salió.
          </SheetDescription>
        </SheetHeader>

        <div className="mt-4 flex flex-col gap-4">
          <ListToolbar
            itemCount={moves.length}
            filters={[
              {
                id: "kind",
                label: "Mostrar",
                value: kind,
                defaultValue: "ALL",
                options: KIND_FILTER_OPTIONS,
                onChange: (value) => setKind(value as MoveKindFilter),
              },
            ]}
          />
          {filteredMoves.length === 0 ? (
            <EmptyState
              icon={<History className="h-6 w-6" aria-hidden="true" />}
              title="Sin movimientos"
              description="Aquí aparecerán compras, ventas, mermas, conteos y preparaciones."
            />
          ) : (
            <StockMoveList moves={filteredMoves} timezone={timezone} showItemName={!item} />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
