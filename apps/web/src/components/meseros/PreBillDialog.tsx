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
import { TicketPaper } from "@/components/screen/TicketPaper";

export function PreBillDialog({ text, onClose }: { text: string | null; onClose: () => void }) {
  return (
    <Dialog open={text !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>La cuenta salió en la impresora</DialogTitle>
          <DialogDescription>La caja ya ve que esta mesa quiere pagar.</DialogDescription>
        </DialogHeader>
        <TicketPaper text={text ?? ""} />
        <DialogFooter>
          <Button type="button" variant="primary" onClick={onClose}>
            Listo
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
