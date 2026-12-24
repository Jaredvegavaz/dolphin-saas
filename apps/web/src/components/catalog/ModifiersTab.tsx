"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, SlidersHorizontal, Trash2 } from "lucide-react";
import { formatCentsToMxn } from "@dolphin/domain";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  GlassPanel,
  toast,
} from "@dolphin/ui";
import { deleteModifierGroupAction } from "@/actions/catalog-modifiers";
import { esMxMessages } from "@/lib/i18n";
import { describeGroupRule } from "./catalog-utils";
import type { CatalogModifierGroupDto } from "./types";

function DeleteModifierGroupDialog({
  group,
  onClose,
}: {
  group: CatalogModifierGroupDto | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);

  async function handleConfirm() {
    if (!group) return;
    setSubmitting(true);
    try {
      const res = await deleteModifierGroupAction({ modifierGroupId: group.id });
      if (!res.ok) {
        toast.error(res.error);
        setSubmitting(false);
        return;
      }
      toast.success(`Grupo "${group.name}" eliminado`);
      onClose();
      router.refresh();
    } catch {
      toast.error("No pudimos eliminar el grupo");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={group !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Eliminar grupo de opciones</DialogTitle>
          <DialogDescription>
            {group
              ? `Se desvinculará "${group.name}" de los ${group.linkedItemCount} platillos asociados.`
              : ""}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="glass" disabled={submitting} onClick={onClose}>
            {esMxMessages.common.cancel}
          </Button>
          <Button type="button" variant="danger" loading={submitting} onClick={handleConfirm}>
            {esMxMessages.common.delete}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ModifiersTab({
  modifierGroups,
  canManageCatalog,
  onEdit,
}: {
  modifierGroups: CatalogModifierGroupDto[];
  canManageCatalog: boolean;
  onEdit: (groupId: string) => void;
}) {
  const [deleteTarget, setDeleteTarget] = useState<CatalogModifierGroupDto | null>(null);

  return (
    <div className="flex flex-col gap-4">
      {modifierGroups.length === 0 ? (
        <EmptyState
          icon={<SlidersHorizontal className="h-6 w-6" aria-hidden="true" />}
          title="Sin opciones ni extras"
          description="Crea un grupo, como Término de la carne o Salsas, y úsalo en varios platillos."
        />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {modifierGroups.map((group) => {
            const optionNames = new Map(group.options.map((o) => [o.id, o.name]));
            return (
              <li key={group.id}>
                <GlassPanel
                  plane={1}
                  radius="card"
                  className="flex h-full flex-col gap-2 py-3 pr-2 pl-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                        {group.name}
                      </h2>
                      <p className="tabular-nums text-sm text-[var(--ink-secondary)]">
                        {describeGroupRule(group)} · En {group.linkedItemCount}{" "}
                        {group.linkedItemCount === 1 ? "platillo" : "platillos"}
                      </p>
                    </div>

                    {canManageCatalog ? (
                      <div className="flex shrink-0 items-center">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          shape="control"
                          onClick={() => onEdit(group.id)}
                          aria-label={`Editar ${group.name}`}
                        >
                          <Pencil className="h-4 w-4 text-[var(--ink-secondary)]" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          shape="control"
                          onClick={() => setDeleteTarget(group)}
                          aria-label={`Eliminar ${group.name}`}
                        >
                          <Trash2 className="h-4 w-4 text-[var(--ink-secondary)]" aria-hidden="true" />
                        </Button>
                      </div>
                    ) : null}
                  </div>

                  <ul className="flex flex-col gap-1 border-t border-[var(--border-subtle)] pt-2 pr-2">
                    {group.options.map((option) => {
                      const excluded = option.excludedOptionIds
                        .map((id) => optionNames.get(id))
                        .filter((name): name is string => Boolean(name));
                      return (
                        <li
                          key={option.id}
                          className="flex items-baseline justify-between gap-3 text-sm text-[var(--ink-primary)]"
                        >
                          <span>
                            {option.name}
                            {!option.isActive || excluded.length > 0 ? (
                              <span className="text-xs text-[var(--ink-secondary)]">
                                {!option.isActive ? " · Inactiva" : ""}
                                {excluded.length > 0 ? ` · No va con ${excluded.join(", ")}` : ""}
                              </span>
                            ) : null}
                          </span>
                          {option.priceExtraCents > 0 ? (
                            <span className="tabular-nums shrink-0 font-medium">
                              {formatCentsToMxn(option.priceExtraCents, { showPlusSign: true })}
                            </span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </GlassPanel>
              </li>
            );
          })}
        </ul>
      )}

      {canManageCatalog ? (
        <DeleteModifierGroupDialog group={deleteTarget} onClose={() => setDeleteTarget(null)} />
      ) : null}
    </div>
  );
}
