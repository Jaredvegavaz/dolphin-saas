import {
  FormField,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@dolphin/ui";
import type { InventoryItemDto, MenuItemChoiceDto } from "./types";

/** What a recipe makes: a dish of the menu, or something prepared to use later. */
export type RecipeTarget = { kind: "dish" | "prep"; id: string };

function toValue(target: RecipeTarget | null): string {
  return target ? `${target.kind}:${target.id}` : "";
}

function fromValue(value: string): RecipeTarget {
  const [kind, id = ""] = value.split(":");
  return { kind: kind === "prep" ? "prep" : "dish", id };
}

export function RecipeTargetSelect({
  label,
  menuItems,
  prepItems,
  value,
  disabled,
  onChange,
}: {
  label: string;
  menuItems: MenuItemChoiceDto[];
  prepItems: InventoryItemDto[];
  value: RecipeTarget | null;
  disabled: boolean;
  onChange: (target: RecipeTarget) => void;
}) {
  return (
    <FormField label={label} required>
      <Select
        value={toValue(value)}
        onValueChange={(next) => onChange(fromValue(next))}
        disabled={disabled}
      >
        <SelectTrigger>
          <SelectValue placeholder="Elige" />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectLabel>Platillos</SelectLabel>
            {menuItems.map((dish) => (
              <SelectItem key={dish.id} value={`dish:${dish.id}`}>
                {dish.name}
              </SelectItem>
            ))}
          </SelectGroup>
          {prepItems.length > 0 ? (
            <SelectGroup>
              <SelectLabel>Lo que preparan ustedes</SelectLabel>
              {prepItems.map((prep) => (
                <SelectItem key={prep.id} value={`prep:${prep.id}`}>
                  {prep.name}
                </SelectItem>
              ))}
            </SelectGroup>
          ) : null}
        </SelectContent>
      </Select>
    </FormField>
  );
}
