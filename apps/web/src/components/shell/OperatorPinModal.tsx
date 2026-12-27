"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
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
import { esMxMessages, POS_ROLE_LABELS } from "@/lib/i18n";
import type { ActiveOperator } from "@/lib/operator-pin";

export interface OperatorPinModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  locationId: string;
  locationName: string;
  activeOperator: ActiveOperator | null;
}

export function OperatorPinModal({
  open,
  onOpenChange,
  locationId,
  locationName,
  activeOperator,
}: OperatorPinModalProps) {
  const router = useRouter();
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
        setLoading(false);
        return;
      }

      toast.success(
        `Operador activo: ${result.operator.fullName} (${POS_ROLE_LABELS[result.operator.posRole]})`,
      );
      setPin("");
      onOpenChange(false);
      router.refresh();
    } catch {
      setError("No pudimos validar el PIN. Intenta de nuevo.");
    } finally {
      setLoading(false);
    }
  }

  async function handleLockOperator() {
    setLoading(true);
    try {
      await clearOperatorAction();
      toast.info("Operador bloqueado en esta terminal");
      setPin("");
      onOpenChange(false);
      router.refresh();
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
          <DialogTitle>¿Quién está usando la caja?</DialogTitle>
          <DialogDescription>
            {activeOperator
              ? `Ahora está ${activeOperator.fullName}. Escribe tu PIN para entrar tú.`
              : `Escribe tu PIN para entrar a ${locationName}.`}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 flex flex-col items-center gap-4">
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
            className="border-0 bg-transparent p-2 shadow-none"
          />

          {activeOperator ? (
            <Button
              type="button"
              variant="glass"
              size="sm"
              disabled={loading}
              onClick={handleLockOperator}
              className="w-full"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>Bloquear</span>
            </Button>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
