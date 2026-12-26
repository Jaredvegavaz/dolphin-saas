"use client";

import { useState, type FormEvent } from "react";
import { ChevronRight, Plus } from "lucide-react";
import type { PaymentMethodBucket } from "@dolphin/db";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  GlassPanel,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@dolphin/ui";
import { createPaymentMethodAction, updatePaymentMethodAction } from "@/actions/settings";
import { FormError } from "@/components/screen/FormError";
import { SettingRow } from "@/components/screen/SettingRow";
import { PAYMENT_KINDS, type PaymentKind } from "@/schemas/settings";
import { useSettingsSave } from "./useSettingsSave";

export interface PaymentMethodItem {
  id: string;
  name: string;
  bucket: PaymentMethodBucket;
  satFormaPagoCode: string;
  isActive: boolean;
}

const KIND_IDS = Object.keys(PAYMENT_KINDS) as PaymentKind[];

function describeKind(method: PaymentMethodItem): string {
  const kind = KIND_IDS.find(
    (id) =>
      PAYMENT_KINDS[id].bucket === method.bucket &&
      PAYMENT_KINDS[id].satFormaPagoCode === method.satFormaPagoCode,
  );
  return kind ? PAYMENT_KINDS[kind].label : "Otra";
}

function PaymentMethodForm({
  method,
  onClose,
}: {
  method: PaymentMethodItem | null;
  onClose: () => void;
}) {
  const { saving, error, save } = useSettingsSave();
  const [kind, setKind] = useState<PaymentKind>("CARD_DEBIT");
  const [name, setName] = useState(method?.name ?? PAYMENT_KINDS.CARD_DEBIT.label);
  const [isActive, setIsActive] = useState(method?.isActive ?? true);

  function handleKindChange(next: PaymentKind) {
    // The suggested name follows the kind until the person writes their own.
    if (name === PAYMENT_KINDS[kind].label) setName(PAYMENT_KINDS[next].label);
    setKind(next);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const saved = method
      ? await save(
          () => updatePaymentMethodAction({ id: method.id, name, isActive }),
          "Forma de pago guardada",
        )
      : await save(() => createPaymentMethodAction({ kind, name }), "Forma de pago agregada");
    if (saved) onClose();
  }

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      noValidate
      className="mt-4 flex flex-col gap-4"
    >
      {method ? null : (
        <FormField label="Tipo" required>
          <Select
            value={kind}
            disabled={saving}
            onValueChange={(value) => handleKindChange(value as PaymentKind)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {KIND_IDS.map((id) => (
                <SelectItem key={id} value={id}>
                  {PAYMENT_KINDS[id].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      )}
      <FormField label="Nombre" required hint="Así aparece al cobrar y en el corte.">
        <Input
          value={name}
          maxLength={40}
          disabled={saving}
          onChange={(event) => setName(event.target.value)}
        />
      </FormField>
      {method ? (
        <SettingRow
          label="Se puede usar al cobrar"
          checked={isActive}
          disabled={saving}
          onCheckedChange={setIsActive}
        />
      ) : null}
      <FormError message={error} />
      <DialogFooter>
        <Button type="button" variant="glass" disabled={saving} onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" loading={saving}>
          Guardar
        </Button>
      </DialogFooter>
    </form>
  );
}

export function PaymentMethodsPanel({ methods }: { methods: PaymentMethodItem[] }) {
  const [editing, setEditing] = useState<PaymentMethodItem | "new" | null>(null);
  const method = editing === "new" ? null : editing;

  return (
    <section aria-labelledby="payment-methods" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="payment-methods" className="text-base font-semibold text-[var(--ink-primary)]">
          Formas de pago
        </h2>
        <Button type="button" variant="glass" size="sm" onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Agregar</span>
        </Button>
      </div>
      <GlassPanel plane={1} radius="card" className="overflow-hidden">
        <ul className="divide-y divide-[var(--border-subtle)]">
          {methods.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => setEditing(item)}
                className="spatial-focus-ring flex min-h-14 w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left hover:bg-[var(--surface-subtle)]"
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-sm font-semibold text-[var(--ink-primary)]">
                    {item.name}
                  </span>
                  <span className="text-xs text-[var(--ink-secondary)]">{describeKind(item)}</span>
                </span>
                {item.isActive ? null : <Badge variant="neutral">Apagada</Badge>}
                <ChevronRight
                  className="h-4 w-4 shrink-0 text-[var(--ink-muted)]"
                  aria-hidden="true"
                />
              </button>
            </li>
          ))}
        </ul>
      </GlassPanel>

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{method ? "Editar forma de pago" : "Nueva forma de pago"}</DialogTitle>
            <DialogDescription>
              {method ? describeKind(method) : "Dolphin la registra; no hace el cargo a la tarjeta."}
            </DialogDescription>
          </DialogHeader>
          {editing ? (
            <PaymentMethodForm
              key={method?.id ?? "new"}
              method={method}
              onClose={() => setEditing(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}
