"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ReadyAlertAudience } from "@dolphin/db";
import { toast } from "@dolphin/ui";
import { setReadyAlertAudienceAction } from "@/actions/ready-alerts";
import { ChoiceField, type Choice } from "@/components/screen/ChoiceField";
import { useActionTransition } from "@/lib/use-action-transition";
import type { ReadyAlertsSummary } from "./types";

const AUDIENCES: readonly Choice<ReadyAlertAudience>[] = [
  {
    value: "TABLE_WAITER",
    title: "Quien abrió la mesa",
    description:
      "Solo suena su teléfono. Si no lo tiene conectado, o el pedido llegó en línea, suenan todos.",
  },
  {
    value: "ALL_WAITERS",
    title: "Todos los meseros",
    description: "Suenan todos los teléfonos conectados y lo recoge el primero que pueda.",
  },
  {
    value: "OFF",
    title: "Nadie",
    description: "Los pedidos listos solo se ven al abrir la pantalla de Meseros.",
  },
];

function describePhones(names: readonly string[]): string {
  if (names.length === 0) {
    return "Hoy no hay teléfonos conectados. Cada mesero enciende sus avisos en Meseros, en Más.";
  }
  return `Teléfonos conectados hoy: ${names.join(", ")}.`;
}

export function ReadyAlertsSetting({ audience, phones }: ReadyAlertsSummary) {
  const router = useRouter();
  const [isPending, startTransition] = useActionTransition();
  const [chosen, setChosen] = useState(audience);

  function handleChange(next: ReadyAlertAudience) {
    const previous = chosen;
    setChosen(next);
    startTransition(async () => {
      const res = await setReadyAlertAudienceAction({ audience: next });
      if (!res.ok) {
        setChosen(previous);
        toast.error(res.error);
        return;
      }
      toast.success("Cambio guardado");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-4">
      <ChoiceField
        name="readyAlertAudience"
        legend="Cuando un pedido está listo, ¿qué teléfono suena?"
        choices={AUDIENCES}
        value={chosen}
        disabled={isPending}
        onChange={handleChange}
      />
      {chosen === "OFF" ? null : (
        <p className="text-sm text-[var(--ink-muted)]">{describePhones(phones)}</p>
      )}
    </div>
  );
}
