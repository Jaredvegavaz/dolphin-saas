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
  FormField,
  Input,
  Textarea,
  toast,
} from "@dolphin/ui";
import { upsertSupplierAction } from "@/actions/purchasing-suppliers";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { SettingRow } from "@/components/screen/SettingRow";
import { esMxMessages } from "@/lib/i18n";
import { formatPhone } from "@/lib/phone";
import { useActionTransition } from "@/lib/use-action-transition";
import type { SupplierDto } from "./types";

export function SupplierFormDialog({
  open,
  supplier,
  onOpenChange,
}: {
  open: boolean;
  supplier: SupplierDto | null;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useActionTransition();
  const [name, setName] = useState(supplier?.name ?? "");
  const [taxId, setTaxId] = useState(supplier?.taxId ?? "");
  const [phone, setPhone] = useState(formatPhone(supplier?.phone));
  const [email, setEmail] = useState(supplier?.email ?? "");
  const [paymentDays, setPaymentDays] = useState(
    String(supplier?.paymentDays ?? 0),
  );
  const [leadDays, setLeadDays] = useState(String(supplier?.leadDays ?? 1));
  const [notes, setNotes] = useState(supplier?.notes ?? "");
  const [isActive, setIsActive] = useState(supplier?.isActive ?? true);

  const handleSave = () => {
    const payInt = Number.parseInt(paymentDays || "0", 10);
    const leadInt = Number.parseInt(leadDays || "1", 10);
    if (!Number.isFinite(payInt) || payInt < 0) {
      toast.error("Días de crédito inválidos");
      return;
    }
    if (!Number.isFinite(leadInt) || leadInt < 0) {
      toast.error("Tiempo de entrega inválido");
      return;
    }

    startTransition(async () => {
      const res = await upsertSupplierAction({
        id: supplier?.id,
        name,
        taxId: taxId || null,
        phone: phone || null,
        email: email || null,
        paymentDays: payInt,
        leadDays: leadInt,
        notes: notes || null,
        isActive,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(supplier ? "Proveedor actualizado" : "Proveedor registrado");
      onOpenChange(false);
      router.refresh();
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {supplier
              ? esMxMessages.purchasing.suppliers.edit
              : esMxMessages.purchasing.suppliers.new}
          </DialogTitle>
          <DialogDescription>
            Con el nombre basta. Después agregas lo que te vende.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 flex flex-col gap-3.5">
          <FormField label="Nombre" required>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Mariscos del Pacífico"
            />
          </FormField>

          <FormField label={esMxMessages.purchasing.suppliers.phone}>
            <Input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="55 4120 8800"
            />
          </FormField>

          <MoreOptions hint="Correo, RFC, crédito, entrega y notas">
            <FormField label={esMxMessages.purchasing.suppliers.email}>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="pedidos@proveedor.mx"
              />
            </FormField>
            <FormField label={esMxMessages.purchasing.suppliers.rfc}>
              <Input
                value={taxId}
                onChange={(e) => setTaxId(e.target.value.toUpperCase())}
                placeholder="MPA180312KL9"
              />
            </FormField>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label={esMxMessages.purchasing.suppliers.paymentTerms}>
                <Input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={365}
                  tabularNums
                  value={paymentDays}
                  onChange={(e) => setPaymentDays(e.target.value)}
                />
              </FormField>
              <FormField label="Días en entregar">
                <Input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={90}
                  tabularNums
                  value={leadDays}
                  onChange={(e) => setLeadDays(e.target.value)}
                />
              </FormField>
            </div>
            <FormField label="Notas">
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                placeholder="Días de reparto, pedido mínimo, horario"
              />
            </FormField>
          </MoreOptions>

          {supplier ? (
            <SettingRow
              label="Le compro a este proveedor"
              description="Si lo apagas, deja de aparecer al pedir. Su historial se queda."
              checked={isActive}
              onCheckedChange={setIsActive}
            />
          ) : null}
        </div>

        <DialogFooter className="mt-5">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button variant="primary" loading={isPending} onClick={handleSave}>
            Guardar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
