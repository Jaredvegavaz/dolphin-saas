"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import { formatCentsToMxn } from "@dolphin/domain";
import {
  Badge,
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
import { ModifierGroupDialog } from "./ModifierGroupDialog";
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
          <DialogTitle>Eliminar grupo de modificadores</DialogTitle>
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
}: {
  modifierGroups: CatalogModifierGroupDto[];
  canManageCatalog: boolean;
}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<CatalogModifierGroupDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CatalogModifierGroupDto | null>(null);

  function openCreate() {
    setEditingGroup(null);
    setDialogOpen(true);
  }

  function openEdit(group: CatalogModifierGroupDto) {
    setEditingGroup(group);
    setDialogOpen(true);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--ink-secondary)]">
          Define grupos reutilizables (términos, salsas, extras) con exclusiones incompatibles.
        </p>

        {canManageCatalog ? (
          <Button type="button" variant="primary" size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{esMxMessages.catalog.modifiers.newGroup}</span>
          </Button>
        ) : null}
      </div>

      {modifierGroups.length === 0 ? (
        <EmptyState
          icon={<SlidersHorizontal className="h-6 w-6" aria-hidden="true" />}
          title="Sin grupos de modificadores"
          description="Crea grupos de selección única o múltiple para personalizar tus platillos."
          action={
            canManageCatalog ? (
              <Button type="button" variant="primary" onClick={openCreate}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{esMxMessages.catalog.modifiers.newGroup}</span>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {modifierGroups.map((group) => {
            const optionNames = new Map(group.options.map((o) => [o.id, o.name]));
            return (
              <GlassPanel
                key={group.id}
                plane={1}
                radius="card"
                className="flex flex-col justify-between gap-3 p-4"
              >
                <div className="flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-col gap-1">
                      <span className="text-base font-semibold text-[var(--ink-primary)]">
                        {group.name}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="occupied" size="sm">
                          {group.selectionType === "SINGLE"
                            ? esMxMessages.catalog.modifiers.singleChoice
                            : esMxMessages.catalog.modifiers.multipleChoice}
                        </Badge>
                        <Badge variant={group.isRequired ? "warning" : "neutral"} size="sm">
                          {group.isRequired
                            ? esMxMessages.catalog.modifiers.requiredBadge
                            : esMxMessages.catalog.modifiers.optional}
                        </Badge>
                        <Badge variant="neutral" size="sm">
                          {esMxMessages.catalog.modifiers.selectionRange
                            .replace("{min}", String(group.minSelect))
                            .replace("{max}", String(group.maxSelect))}
                        </Badge>
                      </div>
                    </div>

                    {canManageCatalog ? (
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          shape="control"
                          onClick={() => openEdit(group)}
                          aria-label={`Editar ${group.name}`}
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          shape="control"
                          onClick={() => setDeleteTarget(group)}
                          aria-label={`Eliminar ${group.name}`}
                        >
                          <Trash2 className="h-4 w-4 text-[var(--status-danger)]" aria-hidden="true" />
                        </Button>
                      </div>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {group.options.map((opt) => {
                      const exclNames = opt.excludedOptionIds
                        .map((id) => optionNames.get(id))
                        .filter((n): n is string => Boolean(n));

                      return (
                        <Badge
                          key={opt.id}
                          variant={opt.isActive ? "neutral" : "danger"}
                          size="sm"
                        >
                          <span>{opt.name}</span>
                          {opt.priceExtraCents > 0 ? (
                            <span className="text-[var(--accent-secondary)]">
                              {formatCentsToMxn(opt.priceExtraCents, { showPlusSign: true })}
                            </span>
                          ) : null}
                          {exclNames.length > 0 ? (
                            <span className="text-[var(--status-warning)]">
                              · Excluye: {exclNames.join(", ")}
                            </span>
                          ) : null}
                        </Badge>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5 text-xs text-[var(--ink-secondary)]">
                  <span>Orden {group.sequence}</span>
                  <span className="tabular-nums">
                    Vinculado a {group.linkedItemCount} platillos
                  </span>
                </div>
              </GlassPanel>
            );
          })}
        </div>
      )}

      {canManageCatalog ? (
        <>
          <ModifierGroupDialog
            open={dialogOpen}
            onOpenChange={setDialogOpen}
            group={editingGroup}
          />
          <DeleteModifierGroupDialog
            group={deleteTarget}
            onClose={() => setDeleteTarget(null)}
          />
        </>
      ) : null}
    </div>
  );
}
