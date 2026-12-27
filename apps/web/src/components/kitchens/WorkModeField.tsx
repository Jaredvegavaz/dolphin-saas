"use client";

import type { KitchenWorkMode } from "@dolphin/db";
import { ChoiceField, type Choice } from "@/components/screen/ChoiceField";

const WORK_MODES: readonly Choice<KitchenWorkMode>[] = [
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
      "Cada platillo le llega a quien tenga menos trabajo pendiente. Elige quién está en esta cocina en Equipo, Quién atiende hoy.",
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
    <ChoiceField
      name="workMode"
      legend="¿Cómo trabaja esta cocina?"
      choices={WORK_MODES}
      value={value}
      disabled={disabled}
      onChange={onChange}
    />
  );
}
