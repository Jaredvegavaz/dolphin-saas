"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  cn,
  toast,
} from "@dolphin/ui";
import type { EmployeePosRole } from "@dolphin/db";
import { createEmployeeAction } from "@/actions/employee";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { esMxMessages, POS_ROLE_LABELS } from "@/lib/i18n";
import type { LocationSummary } from "@/lib/session";
import { createEmployeeSchema } from "@/schemas/employee";
import { reportActionFailure } from "@/lib/action-failure";

const POS_ROLE_OPTIONS: readonly EmployeePosRole[] = [
  "MANAGER",
  "CASHIER",
  "RESTRICTIVE",
  "SUPERVISED",
  "KITCHEN",
];

export function CreateEmployeeDialog({
  open,
  onOpenChange,
  locations,
  defaultLocationId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  locations: LocationSummary[];
  defaultLocationId: string;
}) {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [posRole, setPosRole] = useState<EmployeePosRole>("SUPERVISED");
  const [locationId, setLocationId] = useState(defaultLocationId);
  const [pin, setPin] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  function resetForm() {
    setFullName("");
    setPosRole("SUPERVISED");
    setLocationId(defaultLocationId);
    setPin("");
    setEmail("");
    setPhone("");
    setErrors({});
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = createEmployeeSchema.safeParse({
      fullName,
      posRole,
      locationId,
      pin,
      email,
      phone,
    });

    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "");
        if (key) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const res = await createEmployeeAction(parsed.data);
      if (!res.ok) {
        if (res.error.toLowerCase().includes("pin")) {
          setErrors({ pin: res.error });
        }
        toast.error(res.error);
        setSubmitting(false);
        return;
      }
      toast.success(`${fullName} ya puede entrar con su PIN`);
      resetForm();
      onOpenChange(false);
      router.refresh();
    } catch (error) {
      reportActionFailure(error);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Agregar empleado</DialogTitle>
          <DialogDescription>
            Entrará con el PIN que le pongas aquí.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} noValidate className="mt-4 flex flex-col gap-4">
          <FormField label={esMxMessages.auth.fullName} error={errors.fullName} required>
            <Input
              placeholder="Ej. Valeria Cruz"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              disabled={submitting}
            />
          </FormField>

          <div className={cn("grid gap-4", locations.length > 1 && "sm:grid-cols-2")}>
            <FormField label="Puesto" error={errors.posRole} required>
              <Select
                value={posRole}
                onValueChange={(value) => setPosRole(value as EmployeePosRole)}
                disabled={submitting}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {POS_ROLE_OPTIONS.map((role) => (
                    <SelectItem key={role} value={role}>
                      {POS_ROLE_LABELS[role]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            {locations.length > 1 ? (
            <FormField label="Sucursal" error={errors.locationId} required>
              <Select
                value={locationId}
                onValueChange={setLocationId}
                disabled={submitting}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {locations.map((loc) => (
                    <SelectItem key={loc.id} value={loc.id}>
                      {loc.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            ) : null}
          </div>

          <FormField
            label="PIN (4 a 6 dígitos)"
            error={errors.pin}
            required
          >
            <Input
              tabularNums
              type="password"
              inputMode="numeric"
              maxLength={6}
              placeholder="••••"
              value={pin}
              onChange={(event) =>
                setPin(event.target.value.replace(/\D/g, "").slice(0, 6))
              }
              disabled={submitting}
            />
          </FormField>

          <MoreOptions
            hint="Teléfono y correo"
            hasErrors={Boolean(errors.email || errors.phone)}
          >
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label={`Correo (${esMxMessages.common.optional})`}
              error={errors.email}
            >
              <Input
                type="email"
                placeholder="equipo@restaurante.mx"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={submitting}
              />
            </FormField>

            <FormField
              label={`Teléfono (${esMxMessages.common.optional})`}
              error={errors.phone}
            >
              <Input
                placeholder="+52 55 0000 0000"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                disabled={submitting}
              />
            </FormField>
          </div>
          </MoreOptions>

          <DialogFooter className="mt-2">
            <Button
              type="button"
              variant="ghost"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
            >
              {esMxMessages.common.cancel}
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              Agregar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
