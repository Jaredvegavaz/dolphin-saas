"use client";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@dolphin/ui";
import { InventoryItemForm } from "./InventoryItemForm";
import type {
  InventoryItemDto,
  MenuItemChoiceDto,
  StorageZoneDto,
  UomDto,
} from "./types";

interface InventoryItemSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: InventoryItemDto | null;
  uoms: UomDto[];
  zones: StorageZoneDto[];
  menuItems: MenuItemChoiceDto[];
}

export function InventoryItemSheet({
  open,
  onOpenChange,
  item,
  uoms,
  zones,
  menuItems,
}: InventoryItemSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="max-w-xl">
        <SheetHeader>
          <SheetTitle>{item ? "Editar insumo" : "Nuevo insumo"}</SheetTitle>
          <SheetDescription>
            Configura unidades de almacén y compra, alias entre dimensiones y reglas de reorden.
          </SheetDescription>
        </SheetHeader>

        {open ? (
          <InventoryItemForm
            key={item?.id ?? "new"}
            item={item}
            uoms={uoms}
            zones={zones}
            menuItems={menuItems}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
