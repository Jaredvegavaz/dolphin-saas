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
import { esMxMessages, POS_ROLE_LABELS } from "@/lib/i18n";
import { resetEmployeePinSchema } from "@/schemas/employee";
import { formatPhone } from "@/lib/phone";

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

/** Who the person is and the two things that can change: the PIN and whether they come in. */
export function EmployeeDialog({
  employee,
  canManageTeam,
  showBranch,
  onClose,
  onChangePin,
  onToggle,
}: {
  employee: EmployeeRow | null;
  canManageTeam: boolean;
  showBranch: boolean;
  onClose: () => void;
  onChangePin: (employee: EmployeeRow) => void;
  onToggle: (employee: EmployeeRow) => void;
}) {
  if (!employee) return null;
  const facts = [
    { label: "Puesto", value: POS_ROLE_LABELS[employee.posRole] },
    { label: "Sucursal", value: showBranch ? employee.locationName : null },
    { label: "Teléfono", value: formatPhone(employee.phone) },
    { label: "Correo", value: employee.email },
    { label: "Código de empleado", value: employee.badgeCode },
  ].filter((fact) => fact.value);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{employee.fullName}</DialogTitle>
          <DialogDescription>
            {!employee.isActive
              ? "Ya no puede entrar a Dolphin."
              : employee.hasPin
                ? "Entra con su PIN."
                : "Todavía no puede entrar: le falta su PIN."}
          </DialogDescription>
        </DialogHeader>

        <dl className="mt-4 divide-y divide-[var(--border-subtle)] text-sm">
          {facts.map((fact) => (
            <div key={fact.label} className="flex justify-between gap-4 py-2.5">
              <dt className="text-[var(--ink-secondary)]">{fact.label}</dt>
              <dd className="text-right font-medium text-[var(--ink-primary)]">{fact.value}</dd>
            </div>
          ))}
        </dl>

        {canManageTeam ? (
          <DialogFooter className="mt-4">
            <Button type="button" variant="ghost" onClick={() => onToggle(employee)}>
              {employee.isActive ? "Quitar acceso" : "Dejar entrar otra vez"}
            </Button>
            {employee.isActive ? (
              <Button type="button" variant="primary" onClick={() => onChangePin(employee)}>
                {employee.hasPin ? "Cambiar PIN" : "Crear PIN"}
              </Button>
            ) : null}
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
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
          <DialogTitle>PIN nuevo</DialogTitle>
          <DialogDescription>
            {employee ? `${employee.fullName} entrará con este PIN desde ahora.` : ""}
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
            submitLabel="Guardar PIN"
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
          ? `${employee.fullName} ya puede entrar`
          : `${employee.fullName} ya no puede entrar`,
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
            {nextActive ? "¿Dejar entrar otra vez?" : "¿Quitar acceso?"}
          </DialogTitle>
          <DialogDescription>
            {nextActive
              ? `${employee.fullName} volverá a poder entrar con su PIN.`
              : `${employee.fullName} ya no podrá entrar. Sus ventas se conservan.`}
          </DialogDescription>
        </DialogHeader>

        <DialogFooter className="mt-4">
          <Button
            type="button"
            variant="ghost"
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
            {nextActive ? "Dejar entrar" : "Quitar acceso"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
