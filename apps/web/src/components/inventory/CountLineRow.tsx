import {
  GlassPanel,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@dolphin/ui";
import { describeQuantity } from "@/lib/quantities";

import type { StockCountLineDto, UomDto } from "./types";

export interface DraftCountLine {
  countedQty: string;
  countUomId: string;
}

interface CountLineRowProps {
  line: StockCountLineDto;
  draft: DraftCountLine;
  uoms: UomDto[];
  blindMode: boolean;
  disabled: boolean;
  onChange: (draft: DraftCountLine) => void;
}

export function CountLineRow({
  line,
  draft,
  uoms,
  blindMode,
  disabled,
  onChange,
}: CountLineRowProps) {
  return (
    <GlassPanel plane={2} radius="control" className="grid items-center gap-3 p-3 sm:grid-cols-12">
      <div className="sm:col-span-5">
        <div className="text-sm font-semibold text-[var(--ink-primary)]">{line.itemName}</div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-secondary)]">
          <span>{line.zoneName}</span>
          {!blindMode && line.theoreticalQty !== null ? (
            <span className="tabular-nums">
              · Debe haber {describeQuantity(line.theoreticalQty, line.stockUomSymbol)}
            </span>
          ) : null}
        </div>
      </div>
      <div className="sm:col-span-4">
        <Input
          tabularNums
          inputMode="decimal"
          placeholder="Cantidad contada"
          aria-label={`Cantidad contada de ${line.itemName}`}
          value={draft.countedQty}
          disabled={disabled}
          onChange={(e) => onChange({ ...draft, countedQty: e.target.value })}
        />
      </div>
      <div className="sm:col-span-3">
        <Select
          value={draft.countUomId}
          disabled={disabled}
          onValueChange={(val) => onChange({ ...draft, countUomId: val })}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {uoms.map((u) => (
              <SelectItem key={u.id} value={u.id}>
                {u.symbol}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </GlassPanel>
  );
}
