import {
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@dolphin/ui";
import { describeQuantity } from "@/lib/quantities";
import { joinFacts } from "@/lib/text";
import type { StockCountLineDto, UomDto } from "./types";

export interface DraftCountLine {
  countedQty: string;
  countUomId: string;
}

interface CountLineRowProps {
  line: StockCountLineDto;
  draft: DraftCountLine;
  uoms: UomDto[];
  /** The count covers more than one place. */
  showsZone: boolean;
  blindMode: boolean;
  disabled: boolean;
  onChange: (draft: DraftCountLine) => void;
}

export function CountLineRow({
  line,
  draft,
  uoms,
  showsZone,
  blindMode,
  disabled,
  onChange,
}: CountLineRowProps) {
  const detail = joinFacts([
    showsZone && line.zoneName,
    !blindMode &&
      line.theoreticalQty !== null &&
      `debe haber ${describeQuantity(line.theoreticalQty, line.stockUomSymbol)}`,
  ]);
  return (
    <li className="grid grid-cols-2 items-center gap-2 py-2.5 sm:grid-cols-[minmax(0,1fr)_8rem_9rem]">
      <span className="col-span-2 flex flex-col sm:col-span-1">
        <span className="text-sm font-medium text-[var(--ink-primary)]">{line.itemName}</span>
        {detail ? <span className="text-sm text-[var(--ink-secondary)]">{detail}</span> : null}
      </span>
      <Input
        tabularNums
        inputMode="decimal"
        placeholder="¿Cuánto hay?"
        aria-label={`Cuánto hay de ${line.itemName}`}
        value={draft.countedQty}
        disabled={disabled}
        onChange={(event) => onChange({ ...draft, countedQty: event.target.value })}
      />
      <Select
        value={draft.countUomId}
        disabled={disabled}
        onValueChange={(countUomId) => onChange({ ...draft, countUomId })}
      >
        <SelectTrigger aria-label={`Medida de ${line.itemName}`}>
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
    </li>
  );
}
