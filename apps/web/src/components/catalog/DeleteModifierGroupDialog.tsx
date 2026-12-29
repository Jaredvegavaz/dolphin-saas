"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  toast,
} from "@dolphin/ui";
import { deleteModifierGroupAction } from "@/actions/catalog-modifiers";
import { esMxMessages } from "@/lib/i18n";
import type { CatalogModifierGroupDto } from "./types";

export function DeleteModifierGroupDialog({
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
              ? `"${group.name}" se quita de los platillos que lo usan (${group.linkedItemCount}).`
              : ""}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="ghost" disabled={submitting} onClick={onClose}>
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
