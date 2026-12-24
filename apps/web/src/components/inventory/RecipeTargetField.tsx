import type { RecipeMode } from "@dolphin/db";
import { formatCentsToMxn } from "@dolphin/domain";
import {
  FormField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@dolphin/ui";
import type { InventoryItemDto, MenuItemChoiceDto } from "./types";

interface RecipeTargetFieldProps {
  mode: RecipeMode;
  menuItems: MenuItemChoiceDto[];
  prepItems: InventoryItemDto[];
  value: string;
  disabled: boolean;
  onChange: (id: string) => void;
}

/** What the recipe makes: a dish from the menu or a stocked preparation. */
export function RecipeTargetField({
  mode,
  menuItems,
  prepItems,
  value,
  disabled,
  onChange,
}: RecipeTargetFieldProps) {
  const isDish = mode === "BACKFLUSH_ON_SALE";
  return (
    <FormField label={isDish ? "Platillo" : "Preparación"} className="sm:col-span-2" required>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger>
          <SelectValue placeholder={isDish ? "Selecciona platillo" : "Selecciona preparación"} />
        </SelectTrigger>
        <SelectContent>
          {isDish
            ? menuItems.map((dish) => (
                <SelectItem key={dish.id} value={dish.id}>
                  {dish.name} ({formatCentsToMxn(dish.basePriceCents)})
                </SelectItem>
              ))
            : prepItems.map((prep) => (
                <SelectItem key={prep.id} value={prep.id}>
                  {prep.name} ({prep.stockUomSymbol})
                </SelectItem>
              ))}
        </SelectContent>
      </Select>
    </FormField>
  );
}
