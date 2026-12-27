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
  categoryNames: string[];
}

export function InventoryItemSheet({
  open,
  onOpenChange,
  item,
  uoms,
  zones,
  menuItems,
  categoryNames,
}: InventoryItemSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="max-w-xl">
        <SheetHeader>
          <SheetTitle>{item ? "Editar insumo" : "Nuevo insumo"}</SheetTitle>
          <SheetDescription className={item ? "sr-only" : undefined}>
            {item ? `Datos de ${item.name}` : "Lo que usas para cocinar o vender."}
          </SheetDescription>
        </SheetHeader>

        {open ? (
          <InventoryItemForm
            key={item?.id ?? "new"}
            item={item}
            uoms={uoms}
            zones={zones}
            menuItems={menuItems}
            categoryNames={categoryNames}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
