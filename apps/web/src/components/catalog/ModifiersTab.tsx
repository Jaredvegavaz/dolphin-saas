"use client";

import { SlidersHorizontal } from "lucide-react";
import { EmptyState } from "@dolphin/ui";
import { RowButton, RowList } from "@/components/screen/RowList";
import { esMxMessages } from "@/lib/i18n";
import type { CatalogModifierGroupDto } from "./types";

/** Groups of choices, such as "Término de la carne", that several dishes can share. */
export function ModifiersTab({
  modifierGroups,
  onEdit,
}: {
  modifierGroups: CatalogModifierGroupDto[];
  onEdit: (groupId: string) => void;
}) {
  if (modifierGroups.length === 0) {
    return (
      <EmptyState
        icon={<SlidersHorizontal className="h-6 w-6" aria-hidden="true" />}
        title="Sin opciones ni extras"
        description="Crea un grupo, como Término de la carne o Salsas, y úsalo en varios platillos."
      />
    );
  }
  return (
    <RowList label={esMxMessages.catalog.modifiers.title}>
      {modifierGroups.map((group) => (
        <RowButton
          key={group.id}
          gridClassName="md:grid-cols-[minmax(0,1fr)_auto_1rem]"
          title={group.name}
          subtitle={group.options.map((option) => option.name).join(", ")}
          onOpen={() => onEdit(group.id)}
        >
          <span className="tabular-nums text-right text-sm text-[var(--ink-secondary)]">
            En {group.linkedItemCount} {group.linkedItemCount === 1 ? "platillo" : "platillos"}
          </span>
        </RowButton>
      ))}
    </RowList>
  );
}
