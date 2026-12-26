"use client";

import type { KitchenWorkMode } from "@dolphin/db";
import { cn } from "@dolphin/ui";

const WORK_MODES: { value: KitchenWorkMode; title: string; description: string }[] = [
  {
    value: "TEAM",
    title: "En equipo",
    description:
      "Alguien canta los pedidos y todos cocinan. Sabes qué hizo la cocina, no cada persona.",
  },
  {
    value: "TEAM_NAMED",
    title: "En equipo, con nombre",
    description:
      "Al terminar un platillo se toca quién lo hizo. Sabes cuántos preparó cada quien.",
  },
  {
    value: "SELF_ASSIGN",
    title: "Cada quien toma",
    description:
      "Cada cocinero entra con su PIN en su pantalla y toca «Yo lo hago». Sabes quién hizo cada platillo y cuánto tardó.",
  },
  {
    value: "AUTO_ASSIGN",
    title: "Dolphin reparte",
    description:
      "Cada platillo le llega a quien tenga menos trabajo pendiente. Elige quién está en esta cocina en Personal, Alineación.",
  },
];

export function WorkModeField({
  value,
  disabled,
  onChange,
}: {
  value: KitchenWorkMode;
  disabled: boolean;
  onChange: (value: KitchenWorkMode) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium text-[var(--ink-primary)]">
        ¿Cómo trabaja esta cocina?
      </legend>
      {WORK_MODES.map((mode) => (
        <label
          key={mode.value}
          className={cn(
            "flex min-h-11 cursor-pointer items-start gap-3 rounded-[var(--radius-control)] border px-3.5 py-2.5",
            "focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--accent-secondary)]",
            value === mode.value
              ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)]"
              : "border-[var(--border-subtle)] bg-[var(--surface-subtle)]",
          )}
        >
          <input
            type="radio"
            name="workMode"
            value={mode.value}
            checked={value === mode.value}
            disabled={disabled}
            onChange={() => onChange(mode.value)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent-secondary)]"
          />
          <span className="flex flex-col gap-0.5">
            <span className="text-sm font-medium text-[var(--ink-primary)]">{mode.title}</span>
            <span className="text-xs text-[var(--ink-secondary)]">{mode.description}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
