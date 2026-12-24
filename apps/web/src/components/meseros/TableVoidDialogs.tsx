"use client";

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
} from "@dolphin/ui";
import type { PosOrderLineDto } from "@/components/pos/types";

export interface TableVoidDialogsProps {
  voidTargetLine: PosOrderLineDto | null;
  voidReason: string;
  onVoidReasonChange: (next: string) => void;
  voidingLine: boolean;
  onCloseLineVoid: () => void;
  onConfirmLineVoid: () => void;
  voidAccountOpen: boolean;
  voidAccountReason: string;
  onVoidAccountReasonChange: (next: string) => void;
  voidingAccount: boolean;
  onCloseAccountVoid: () => void;
  onConfirmAccountVoid: () => void;
  preBillPreview: string | null;
  onClosePreBill: () => void;
}

export function TableVoidDialogs({
  voidTargetLine,
  voidReason,
  onVoidReasonChange,
  voidingLine,
  onCloseLineVoid,
  onConfirmLineVoid,
  voidAccountOpen,
  voidAccountReason,
  onVoidAccountReasonChange,
  voidingAccount,
  onCloseAccountVoid,
  onConfirmAccountVoid,
  preBillPreview,
  onClosePreBill,
}: TableVoidDialogsProps) {
  return (
    <>
      <Dialog open={Boolean(voidTargetLine)} onOpenChange={(o) => !o && onCloseLineVoid()}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Cancelar platillo</DialogTitle>
            <DialogDescription>
              {voidTargetLine
                ? `¿Deseas cancelar ${voidTargetLine.qty}× ${voidTargetLine.productNameSnapshot}?`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <Input
            value={voidReason}
            onChange={(e) => onVoidReasonChange(e.target.value)}
            placeholder="Motivo opcional..."
          />
          <DialogFooter>
            <Button type="button" variant="glass" onClick={onCloseLineVoid}>
              Volver
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={voidingLine}
              onClick={onConfirmLineVoid}
            >
              Confirmar cancelación
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={voidAccountOpen} onOpenChange={(o) => !o && onCloseAccountVoid()}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Anular cuenta</DialogTitle>
            <DialogDescription>
              Esta acción cancela todo el pedido de la mesa y notifica a cocina.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={voidAccountReason}
            onChange={(e) => onVoidAccountReasonChange(e.target.value)}
            placeholder="Motivo obligatorio (ej. Error de captura)"
          />
          <DialogFooter>
            <Button type="button" variant="glass" onClick={onCloseAccountVoid}>
              Cancelar
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={voidingAccount}
              onClick={onConfirmAccountVoid}
            >
              Anular cuenta
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(preBillPreview)} onOpenChange={(o) => !o && onClosePreBill()}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Pre-cuenta enviada a impresión</DialogTitle>
            <DialogDescription>
              La mesa queda marcada esperando cobro en caja.
            </DialogDescription>
          </DialogHeader>
          <pre className="max-h-72 overflow-auto rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--glass-plane-1)] p-3 font-mono text-xs whitespace-pre-wrap text-[var(--ink-primary)]">
            {preBillPreview}
          </pre>
          <DialogFooter>
            <Button type="button" variant="primary" onClick={onClosePreBill}>
              Listo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
