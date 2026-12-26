"use client";

import Link from "next/link";
import {
  FormField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@dolphin/ui";
import { ChoiceField, type Choice } from "@/components/screen/ChoiceField";
import type { KitchenOutput, KitchenPrinterOption } from "./types";

const OUTPUTS: readonly Choice<KitchenOutput>[] = [
  {
    value: "SCREEN",
    title: "Pantalla",
    description: "Los pedidos aparecen en su pantalla y ahí se marcan listos.",
  },
  {
    value: "PRINTER",
    title: "Impresora",
    description: "Cada pedido sale en papel. Nadie tiene que tocar una pantalla.",
  },
  {
    value: "BOTH",
    title: "Pantalla e impresora",
    description: "Sale en papel y también se marca listo en su pantalla.",
  },
];

export function KitchenOutputField({
  output,
  printerId,
  printers,
  disabled,
  onOutputChange,
  onPrinterChange,
}: {
  output: KitchenOutput;
  printerId: string | null;
  printers: KitchenPrinterOption[];
  disabled: boolean;
  onOutputChange: (output: KitchenOutput) => void;
  onPrinterChange: (printerId: string) => void;
}) {
  return (
    <>
      <ChoiceField
        name="kitchenOutput"
        legend="¿Cómo recibe los pedidos?"
        choices={OUTPUTS}
        value={output}
        disabled={disabled}
        onChange={onOutputChange}
      />
      {output === "SCREEN" ? null : printers.length === 0 ? (
        <p
          role="status"
          className="rounded-[var(--radius-control)] border border-[var(--status-warning)] bg-[var(--status-warning-soft)] px-3 py-2 text-sm text-[var(--ink-primary)]"
        >
          Todavía no tienes impresoras de cocina.{" "}
          <Link
            href="/app/impresoras"
            className="spatial-focus-ring font-medium text-[var(--accent-secondary)] underline"
          >
            Agregar una impresora
          </Link>
        </p>
      ) : (
        <FormField label="¿Cuál impresora?" required>
          <Select value={printerId ?? ""} onValueChange={onPrinterChange} disabled={disabled}>
            <SelectTrigger>
              <SelectValue placeholder="Elige una impresora" />
            </SelectTrigger>
            <SelectContent>
              {printers.map((printer) => (
                <SelectItem key={printer.id} value={printer.id}>
                  {printer.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      )}
    </>
  );
}
