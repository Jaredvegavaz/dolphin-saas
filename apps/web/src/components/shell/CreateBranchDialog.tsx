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
import { MoreOptions } from "@/components/screen/MoreOptions";
import { TaxZoneField } from "@/components/settings/TaxZoneField";
import { esMxMessages } from "@/lib/i18n";
import { createBranchSchema } from "@/schemas/branch";
import { reportActionFailure } from "@/lib/action-failure";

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
          <DialogTitle>{esMxMessages.branchSwitcher.addBranch}</DialogTitle>
          <DialogDescription>
            Cada sucursal tiene su propia caja, sus mesas y su inventario.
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

          <FormField label="Dirección" error={errors.address}>
            <Input
              placeholder="Calle, número, colonia y ciudad"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              disabled={submitting}
            />
          </FormField>

          <MoreOptions hint="Teléfono e IVA" hasErrors={Boolean(errors.phone)}>
            <FormField label="Teléfono" error={errors.phone}>
              <Input
                type="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                disabled={submitting}
              />
            </FormField>
            <TaxZoneField value={taxZone} disabled={submitting} onChange={setTaxZone} />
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
              {esMxMessages.common.create}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
