"use client";

import { useState, type FormEvent } from "react";
import { Button, FormField, GlassPanel, Input } from "@dolphin/ui";
import { updateBranchSettingsAction } from "@/actions/settings";
import { ChoiceField, type Choice } from "@/components/screen/ChoiceField";
import { FormError } from "@/components/screen/FormError";
import { ScreenHeader } from "@/components/screen/ScreenHeader";
import type { LocationSummary } from "@/lib/session";
import { useSettingsSave } from "./useSettingsSave";

type TaxZone = LocationSummary["taxZone"];

const TAX_ZONES: readonly Choice<TaxZone>[] = [
  { value: "GENERAL_16", title: "IVA 16%", description: "La mayor parte del país." },
  {
    value: "BORDER_8",
    title: "IVA 8%",
    description: "Solo si tienes el estímulo fiscal de zona fronteriza.",
  },
];

export function BranchSettingsForm({
  organizationName,
  canRenameRestaurant,
  location,
}: {
  organizationName: string;
  canRenameRestaurant: boolean;
  location: LocationSummary;
}) {
  const { saving, error, save } = useSettingsSave();
  const [form, setForm] = useState({
    organizationName,
    name: location.name,
    phone: location.phone ?? "",
    address: location.address ?? "",
    postalCode: location.postalCode ?? "",
    taxZone: location.taxZone,
  });

  const field = (key: Exclude<keyof typeof form, "taxZone">) => ({
    value: form[key],
    disabled: saving,
    onChange: (event: { target: { value: string } }) =>
      setForm((prev) => ({ ...prev, [key]: event.target.value })),
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save(() => updateBranchSettingsAction(form), "Datos guardados");
  }

  return (
    <GlassPanel plane={2} radius="window" className="flex flex-col gap-5 p-4 sm:p-6">
      <ScreenHeader title="Datos de la sucursal" backHref="/app/configuracion" />
      <form onSubmit={handleSubmit} noValidate className="flex max-w-xl flex-col gap-4">
        <FormField
          label="Nombre del restaurante"
          required
          hint={canRenameRestaurant ? undefined : "Solo el dueño puede cambiarlo."}
        >
          <Input
            {...field("organizationName")}
            disabled={saving || !canRenameRestaurant}
            maxLength={80}
          />
        </FormField>
        <FormField label="Nombre de esta sucursal" required>
          <Input {...field("name")} maxLength={80} placeholder="Ej. Centro" />
        </FormField>
        <FormField label="Teléfono" hint="Sale en el ticket.">
          <Input {...field("phone")} type="tel" inputMode="tel" maxLength={24} />
        </FormField>
        <FormField label="Dirección" hint="Sale en el ticket.">
          <Input {...field("address")} maxLength={200} autoComplete="street-address" />
        </FormField>
        <FormField label="Código postal" required>
          <Input {...field("postalCode")} inputMode="numeric" maxLength={5} />
        </FormField>
        <ChoiceField
          name="taxZone"
          legend="¿Qué IVA cobras?"
          choices={TAX_ZONES}
          value={form.taxZone}
          disabled={saving}
          onChange={(taxZone) => setForm((prev) => ({ ...prev, taxZone }))}
        />
        <FormError message={error} />
        <Button type="submit" variant="primary" loading={saving} className="self-start">
          Guardar
        </Button>
      </form>
    </GlassPanel>
  );
}
