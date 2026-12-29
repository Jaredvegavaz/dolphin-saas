"use client";

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@dolphin/ui";

interface UnsavedChangesDialogProps {
  open: boolean;
  onStay: () => void;
  onLeave: () => void;
}

export function UnsavedChangesDialog({ open, onStay, onLeave }: UnsavedChangesDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onStay())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>¿Salir sin guardar?</DialogTitle>
          <DialogDescription>Los cambios que hiciste se perderán.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="glass" onClick={onLeave}>
            Salir sin guardar
          </Button>
          <Button type="button" variant="primary" onClick={onStay}>
            Seguir editando
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
