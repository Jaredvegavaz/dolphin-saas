"use client";

import {
  FormField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@dolphin/ui";
import type { CatalogKitchenDto } from "./types";

const DEFAULT_SENTINEL = "__default__";

/** "Se prepara en". Hidden with fewer than two kitchens: there is nothing to choose. */
export function KitchenSelect({
  kitchens,
  value,
  defaultLabel,
  disabled,
  onChange,
}: {
  kitchens: CatalogKitchenDto[];
  value: string | null;
  /** What happens when no kitchen is chosen here. */
  defaultLabel: string;
  disabled: boolean;
  onChange: (stationId: string | null) => void;
}) {
  if (kitchens.length < 2) return null;
  const selected = kitchens.some((kitchen) => kitchen.id === value) ? value : null;
  return (
    <FormField label="Se prepara en">
      <Select
        value={selected ?? DEFAULT_SENTINEL}
        onValueChange={(next) => onChange(next === DEFAULT_SENTINEL ? null : next)}
        disabled={disabled}
      >
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={DEFAULT_SENTINEL}>{defaultLabel}</SelectItem>
          {kitchens.map((kitchen) => (
            <SelectItem key={kitchen.id} value={kitchen.id}>
              {kitchen.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FormField>
  );
}
