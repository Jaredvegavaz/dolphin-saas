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
  PinPad,
  toast,
} from "@dolphin/ui";
import type { EmployeePosRole } from "@dolphin/db";
import {
  resetEmployeePinAction,
  toggleEmployeeActiveAction,
} from "@/actions/employee";
import { esMxMessages } from "@/lib/i18n";
import { resetEmployeePinSchema } from "@/schemas/employee";

export interface EmployeeRow {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  badgeCode: string | null;
  posRole: EmployeePosRole;
  locationId: string;
  locationName: string;
  isActive: boolean;
  hasPin: boolean;
}

export function ResetPinDialog({
  employee,
  onClose,
}: {
  employee: EmployeeRow | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  async function handleComplete(nextPin: string) {
    if (!employee) return;
    const parsed = resetEmployeePinSchema.safeParse({
      employeeId: employee.id,
      pin: nextPin,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "PIN inválido");
      return;
    }

    setError(undefined);
    setSubmitting(true);
    try {
      const res = await resetEmployeePinAction(parsed.data);
      if (!res.ok) {
        setError(res.error);
        setSubmitting(false);
        return;
      }
      toast.success(`PIN actualizado para ${employee.fullName}`);
      setPin("");
      onClose();
      router.refresh();
    } catch {
      setError("No pudimos actualizar el PIN");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={employee !== null}
      onOpenChange={(open) => {
        if (!open) {
          setPin("");
          setError(undefined);
          onClose();
        }
      }}
    >
      <DialogContent className="max-w-sm">
        <DialogHeader className="text-center">
          <DialogTitle>Restablecer PIN</DialogTitle>
          <DialogDescription>
            {employee ? `Nuevo PIN para ${employee.fullName}` : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 flex justify-center">
          <PinPad
            value={pin}
            onValueChange={(next) => {
              setPin(next);
              if (error) setError(undefined);
            }}
            onComplete={handleComplete}
            loading={submitting}
            error={error}
            submitLabel="Guardar nuevo PIN"
            clearLabel={esMxMessages.pinPad.clear}
            backspaceLabel={esMxMessages.pinPad.backspace}
            className="border-0 bg-transparent p-2 shadow-none"
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function ToggleEmployeeDialog({
  employee,
  onClose,
}: {
  employee: EmployeeRow | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);

  if (!employee) {
    return null;
  }

  const nextActive = !employee.isActive;

  async function handleConfirm() {
    if (!employee) return;
    setSubmitting(true);
    try {
      const res = await toggleEmployeeActiveAction({
        employeeId: employee.id,
        isActive: nextActive,
      });
      if (!res.ok) {
        toast.error(res.error);
        setSubmitting(false);
        return;
      }
      toast.success(
        nextActive
          ? `${employee.fullName} reactivado`
          : `${employee.fullName} desactivado`,
      );
      onClose();
      router.refresh();
    } catch {
      toast.error("No pudimos actualizar el estado");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {nextActive ? "Reactivar empleado" : "Desactivar empleado"}
          </DialogTitle>
          <DialogDescription>
            {nextActive
              ? `${employee.fullName} volverá a poder desbloquear terminales con su PIN.`
              : `${employee.fullName} ya no podrá iniciar sesión con PIN hasta que lo reactives.`}
          </DialogDescription>
        </DialogHeader>

        <DialogFooter className="mt-4">
          <Button
            type="button"
            variant="glass"
            disabled={submitting}
            onClick={onClose}
          >
            {esMxMessages.common.cancel}
          </Button>
          <Button
            type="button"
            variant={nextActive ? "brand" : "danger"}
            loading={submitting}
            onClick={handleConfirm}
          >
            {nextActive ? "Reactivar" : "Desactivar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
