"use client";

import { useState } from "react";
import { Lock } from "lucide-react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  PinPad,
  toast,
} from "@dolphin/ui";
import { clearOperatorAction, switchOperatorByPinAction } from "@/actions/operator";
import type { WaiterOperatorDto } from "@/components/meseros/types";
import { esMxMessages, POS_ROLE_LABELS } from "@/lib/i18n";

export interface WaiterOperatorModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  locationId: string;
  locationName: string;
  activeOperator: WaiterOperatorDto | null;
  onSwitched: () => Promise<void>;
}

export function WaiterOperatorModal({
  open,
  onOpenChange,
  locationId,
  locationName,
  activeOperator,
  onSwitched,
}: WaiterOperatorModalProps) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);

  async function handleComplete(submittedPin: string) {
    setError(undefined);
    setLoading(true);

    try {
      const result = await switchOperatorByPinAction({
        pin: submittedPin,
        locationId,
      });

      if (!result.ok) {
        setError(result.error);
        setPin("");
        return;
      }

      toast.success(
        `Mesero activo: ${result.operator.fullName} (${POS_ROLE_LABELS[result.operator.posRole]})`,
      );
      setPin("");
      onOpenChange(false);
      await onSwitched();
    } catch {
      setError("No pudimos validar el PIN. Inténtalo de nuevo.");
    } finally {
      setLoading(false);
    }
  }

  async function handleClearOperator() {
    setLoading(true);
    try {
      await clearOperatorAction();
      toast.info("Operador desvinculado de este dispositivo");
      setPin("");
      onOpenChange(false);
      await onSwitched();
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          setPin("");
          setError(undefined);
        }
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="max-w-sm">
        <DialogHeader className="text-center">
          <DialogTitle>Cambiar mesero por PIN</DialogTitle>
          <DialogDescription>
            {locationName}
            {activeOperator
              ? ` · Activo: ${activeOperator.fullName} (${POS_ROLE_LABELS[activeOperator.posRole]})`
              : " · Sin PIN activo"}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-3 flex flex-col items-center gap-3">
          <PinPad
            value={pin}
            onValueChange={(next) => {
              setPin(next);
              if (error) setError(undefined);
            }}
            onComplete={handleComplete}
            loading={loading}
            error={error}
            submitLabel={esMxMessages.pinPad.submit}
            clearLabel={esMxMessages.pinPad.clear}
            backspaceLabel={esMxMessages.pinPad.backspace}
            className="border-0 bg-transparent p-1 shadow-none"
          />

          {activeOperator ? (
            <Button
              type="button"
              variant="glass"
              size="sm"
              disabled={loading}
              onClick={handleClearOperator}
              className="w-full"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>Bloquear PIN de mesero</span>
            </Button>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
