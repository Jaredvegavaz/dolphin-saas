import {
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@dolphin/ui";
import type { UomDto } from "./types";

/** How much the recipe makes: a number and its unit. */
export function RecipeYieldField({
  label,
  qty,
  uomId,
  uoms,
  disabled,
  onChange,
}: {
  label: string;
  qty: string;
  uomId: string;
  uoms: UomDto[];
  disabled: boolean;
  onChange: (change: { outputQty?: string; outputUomId?: string }) => void;
}) {
  return (
    <fieldset className="flex flex-col">
      <legend className="mb-1.5 text-sm font-medium text-[var(--ink-primary)]">{label}</legend>
      <div className="grid grid-cols-2 gap-2">
        <Input
          tabularNums
          inputMode="decimal"
          aria-label={label}
          value={qty}
          onChange={(event) => onChange({ outputQty: event.target.value })}
          disabled={disabled}
        />
        <Select
          value={uomId}
          onValueChange={(outputUomId) => onChange({ outputUomId })}
          disabled={disabled}
        >
          <SelectTrigger aria-label="Medida">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {uoms.map((uom) => (
              <SelectItem key={uom.id} value={uom.id}>
                {uom.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </fieldset>
  );
}
