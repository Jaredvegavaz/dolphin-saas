"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@dolphin/ui";
import { formatHourNumber } from "./catalog-utils";

/** Half-hour picker; the value is the hour as a decimal string (13.5 is 13:30). */
export function HourSelect({
  value,
  from,
  to,
  disabled,
  onChange,
}: {
  value: string;
  from: number;
  to: number;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const steps = Array.from({ length: (to - from) * 2 + 1 }, (_, index) => from + index / 2);
  const current = Number(value);
  const hours = steps.includes(current)
    ? steps
    : [...steps, current].sort((a, b) => a - b);

  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {hours.map((hour) => (
          <SelectItem key={hour} value={String(hour)}>
            {formatHourNumber(hour)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
