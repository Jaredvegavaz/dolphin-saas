"use client";

import { useState, type FormEvent } from "react";
import { Button, FormField, GlassPanel, Input, Switch } from "@dolphin/ui";
import { updateRegisterSettingsAction } from "@/actions/settings";
import { FormError } from "@/components/screen/FormError";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { ScreenHeader } from "@/components/screen/ScreenHeader";
import { TIP_PRESET_COUNT } from "@/schemas/settings";
import { PaymentMethodsPanel, type PaymentMethodItem } from "./PaymentMethodsPanel";
import { useSettingsSave } from "./useSettingsSave";

export interface RegisterSettings {
  id: string;
  name: string;
  tipPresetBps: number[];
  maxClosingDiffCents: number;
  voidNeedsManager: boolean;
  maxSoloDiscountBps: number;
}

const DEFAULT_TIPS = [10, 15, 20];

function RegisterForm({ register }: { register: RegisterSettings }) {
  const { saving, error, save } = useSettingsSave();
  const [name, setName] = useState(register.name);
  const [tips, setTips] = useState(() =>
    Array.from({ length: TIP_PRESET_COUNT }, (_, index) => {
      const saved = register.tipPresetBps[index];
      return String(saved === undefined ? DEFAULT_TIPS[index] : Math.round(saved / 100));
    }),
  );
  const [maxDiff, setMaxDiff] = useState(String(register.maxClosingDiffCents / 100));
  const [voidNeedsManager, setVoidNeedsManager] = useState(register.voidNeedsManager);
  const [soloDiscount, setSoloDiscount] = useState(String(register.maxSoloDiscountBps / 100));

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save(
      () =>
        updateRegisterSettingsAction({
          registerId: register.id,
          name,
          // An empty field is not zero: the server asks for the number.
          tipPercents: tips.map((tip) => (tip.trim() ? Number(tip) : Number.NaN)),
          maxClosingDiffCents: maxDiff.trim() ? Math.round(Number(maxDiff) * 100) : Number.NaN,
          voidNeedsManager,
          maxSoloDiscountPercent: soloDiscount.trim() ? Number(soloDiscount) : Number.NaN,
        }),
      "Caja guardada",
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <h2 className="text-base font-semibold text-[var(--ink-primary)]">Caja</h2>
      <FormField label="Nombre de la caja" required>
        <Input
          value={name}
          maxLength={40}
          disabled={saving}
          onChange={(event) => setName(event.target.value)}
        />
      </FormField>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium text-[var(--ink-primary)]">
          Propinas que se sugieren al cobrar
        </legend>
        <div className="grid grid-cols-3 gap-2">
          {tips.map((tip, index) => (
            <div key={index} className="relative">
              <Input
                aria-label={`Propina ${index + 1}, en porcentaje`}
                value={tip}
                inputMode="numeric"
                maxLength={2}
                disabled={saving}
                className="pr-8"
                onChange={(event) =>
                  setTips((prev) =>
                    prev.map((value, i) => (i === index ? event.target.value : value)),
                  )
                }
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-[var(--ink-secondary)]"
              >
                %
              </span>
            </div>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-sm font-medium text-[var(--ink-primary)]">
          Cuándo hace falta el PIN de un gerente
        </legend>
        <label className="flex min-h-11 items-center justify-between gap-3">
          <span className="flex flex-col">
            <span className="text-sm text-[var(--ink-primary)]">
              Para cancelar o devolver dinero
            </span>
            <span className="text-sm text-[var(--ink-muted)]">
              Lo que cocina todavía no ve se quita sin PIN
            </span>
          </span>
          <Switch
            checked={voidNeedsManager}
            disabled={saving}
            onCheckedChange={setVoidNeedsManager}
          />
        </label>
        <FormField
          label="Para descuentos de más de (%)"
          required
          hint="Con 0, todo descuento pide PIN. Con 100, ninguno. El motivo siempre queda escrito."
        >
          <Input
            value={soloDiscount}
            inputMode="numeric"
            maxLength={3}
            disabled={saving}
            onChange={(event) => setSoloDiscount(event.target.value)}
          />
        </FormField>
      </fieldset>

      <MoreOptions hint={`Hasta $${maxDiff || "0"} de diferencia al cerrar`}>
        <FormField
          label="Diferencia permitida al cerrar caja (pesos)"
          required
          hint="Si falta o sobra más que esto, el cierre pide el PIN de un gerente."
        >
          <Input
            value={maxDiff}
            inputMode="decimal"
            disabled={saving}
            onChange={(event) => setMaxDiff(event.target.value)}
          />
        </FormField>
      </MoreOptions>

      <FormError message={error} />
      <Button type="submit" variant="primary" loading={saving} className="self-start">
        Guardar
      </Button>
    </form>
  );
}

export function CheckoutSettings({
  register,
  methods,
}: {
  register: RegisterSettings | null;
  methods: PaymentMethodItem[];
}) {
  return (
    <GlassPanel plane={2} radius="window" className="flex flex-col gap-5 p-4 sm:p-6">
      <ScreenHeader title="Caja y formas de pago" backHref="/app/configuracion" />
      <div className="grid items-start gap-8 lg:grid-cols-2">
        {register ? <RegisterForm register={register} /> : null}
        <PaymentMethodsPanel methods={methods} />
      </div>
    </GlassPanel>
  );
}
