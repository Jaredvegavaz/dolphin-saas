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
  toast,
} from "@dolphin/ui";
import { createBranchAction } from "@/actions/branch";
import { esMxMessages } from "@/lib/i18n";
import { createBranchSchema } from "@/schemas/branch";

export interface CreateBranchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type TaxZoneValue = "GENERAL_16" | "BORDER_8";

export function CreateBranchDialog({
  open,
  onOpenChange,
}: CreateBranchDialogProps) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [taxZone, setTaxZone] = useState<TaxZoneValue>("GENERAL_16");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  function resetForm() {
    setName("");
    setPostalCode("");
    setTaxZone("GENERAL_16");
    setAddress("");
    setPhone("");
    setErrors({});
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = createBranchSchema.safeParse({
      name,
      postalCode,
      taxZone,
      address,
      phone,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "");
        if (key) nextErrors[key] = issue.message;
      }
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);

    try {
      const result = await createBranchAction(parsed.data);
      if (!result.ok) {
        toast.error(result.error);
        setSubmitting(false);
        return;
      }

      toast.success(`Sucursal "${result.data.name}" creada y activada`);
      resetForm();
      onOpenChange(false);
      router.refresh();
    } catch {
      toast.error("No pudimos crear la sucursal. Intenta de nuevo.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{esMxMessages.branchSwitcher.addBranch}</DialogTitle>
          <DialogDescription>
            Configura una nueva ubicación con su propia zona fiscal y horario.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} noValidate className="mt-4 flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Nombre de sucursal" error={errors.name} required>
              <Input
                placeholder="Ej. Condesa"
                value={name}
                onChange={(event) => setName(event.target.value)}
                disabled={submitting}
              />
            </FormField>

            <FormField label="Código postal" error={errors.postalCode} required>
              <Input
                tabularNums
                inputMode="numeric"
                maxLength={5}
                placeholder="06140"
                value={postalCode}
                onChange={(event) =>
                  setPostalCode(event.target.value.replace(/\D/g, "").slice(0, 5))
                }
                disabled={submitting}
              />
            </FormField>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-[var(--ink-primary)]">
              Zona fiscal (IVA)
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setTaxZone("GENERAL_16")}
                className={`spatial-focus-ring flex min-h-11 cursor-pointer flex-col items-start rounded-[var(--radius-control)] border px-3 py-2 text-left transition-colors duration-150 ${
                  taxZone === "GENERAL_16"
                    ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)]"
                    : "border-[var(--border-subtle)] bg-[var(--surface-input)]"
                }`}
              >
                <span className="text-xs font-semibold text-[var(--ink-primary)]">
                  General 16%
                </span>
                <span className="text-[11px] text-[var(--ink-secondary)]">
                  CDMX / Interior
                </span>
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => setTaxZone("BORDER_8")}
                className={`spatial-focus-ring flex min-h-11 cursor-pointer flex-col items-start rounded-[var(--radius-control)] border px-3 py-2 text-left transition-colors duration-150 ${
                  taxZone === "BORDER_8"
                    ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)]"
                    : "border-[var(--border-subtle)] bg-[var(--surface-input)]"
                }`}
              >
                <span className="text-xs font-semibold text-[var(--ink-primary)]">
                  Frontera 8%
                </span>
                <span className="text-[11px] text-[var(--ink-secondary)]">
                  Región fronteriza
                </span>
              </button>
            </div>
          </div>

          <FormField
            label={`Dirección (${esMxMessages.common.optional})`}
            error={errors.address}
          >
            <Input
              placeholder="Calle, número, colonia y ciudad"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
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

          <DialogFooter className="mt-2">
            <Button
              type="button"
              variant="glass"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
            >
              {esMxMessages.common.cancel}
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              {esMxMessages.common.create}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
