"use client";

import { ChoiceField, type Choice } from "@/components/screen/ChoiceField";
import type { LocationSummary } from "@/lib/session";

type TaxZone = LocationSummary["taxZone"];

const TAX_ZONES: readonly Choice<TaxZone>[] = [
  { value: "GENERAL_16", title: "IVA 16%", description: "La mayor parte del país." },
  {
    value: "BORDER_8",
    title: "IVA 8%",
    description: "Solo si tienes el estímulo fiscal de zona fronteriza.",
  },
];

export function TaxZoneField({
  value,
  disabled,
  onChange,
}: {
  value: TaxZone;
  disabled: boolean;
  onChange: (value: TaxZone) => void;
}) {
  return (
    <ChoiceField
      name="taxZone"
      legend="¿Qué IVA cobras?"
      choices={TAX_ZONES}
      value={value}
      disabled={disabled}
      onChange={onChange}
    />
  );
}
