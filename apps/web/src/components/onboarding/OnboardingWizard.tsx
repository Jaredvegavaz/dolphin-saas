"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button, cn, DolphinLogo, FormField, GlassPanel, Input, PinPad } from "@dolphin/ui";
import type { z } from "zod";
import { completeOnboardingAction } from "@/actions/onboarding";
import { SettingRow } from "@/components/screen/SettingRow";
import { esMxMessages, t } from "@/lib/i18n";
import type { ServiceStyle } from "@/lib/restaurant-features";
import {
  onboardingBranchSchema,
  onboardingNameSchema,
  onboardingPinSchema,
  onboardingServiceSchema,
  type OnboardingInput,
} from "@/schemas/onboarding";

const STEPS = ["name", "service", "branch", "pin"] as const;
type Step = (typeof STEPS)[number];

const HEADINGS: Record<Exclude<Step, "pin">, { title: string; hint: string }> = {
  name: { title: "¿Cómo se llama tu restaurante?", hint: "Así va a salir en tus tickets." },
  service: {
    title: "¿Cómo vendes?",
    hint: "Elige todas las que uses. Con esto te mostramos solo lo que necesitas.",
  },
  branch: { title: "¿Dónde está?", hint: "Si tienes más sucursales, las agregas después." },
};

const SERVICE_CHOICES: readonly { id: ServiceStyle; title: string; description: string }[] = [
  { id: "tables", title: "En mesas", description: "Los clientes se sientan y los atienden." },
  { id: "counter", title: "En mostrador", description: "Piden y pagan en la caja." },
  { id: "delivery", title: "A domicilio", description: "Reciben su pedido en casa." },
];

function readErrors(schema: z.ZodType, values: unknown): Record<string, string> {
  const parsed = schema.safeParse(values);
  if (parsed.success) return {};
  return Object.fromEntries(
    parsed.error.issues.map((issue) => [String(issue.path[0] ?? ""), issue.message]),
  );
}

/** First visit of a new restaurant: one question per screen. */
export function OnboardingWizard({ userName }: { userName: string }) {
  const router = useRouter();
  const [stepIndex, setStepIndex] = useState(0);
  const [form, setForm] = useState<OnboardingInput>({
    restaurantName: "",
    serviceStyles: [],
    locationName: "Matriz",
    postalCode: "",
    taxZone: "GENERAL_16",
    address: "",
    managerPin: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const step = STEPS[stepIndex] ?? "name";

  function update(patch: Partial<OnboardingInput>) {
    setForm((prev) => ({ ...prev, ...patch }));
    setErrors({});
  }

  function toggleService(id: ServiceStyle) {
    update({
      serviceStyles: form.serviceStyles.includes(id)
        ? form.serviceStyles.filter((style) => style !== id)
        : [...form.serviceStyles, id],
    });
  }

  function goBack() {
    setErrors({});
    setStepIndex((index) => index - 1);
  }

  function handleNext(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const schemas = {
      name: onboardingNameSchema,
      service: onboardingServiceSchema,
      branch: onboardingBranchSchema,
      pin: onboardingPinSchema,
    };
    const found = readErrors(schemas[step], form);
    setErrors(found);
    if (Object.keys(found).length === 0) setStepIndex((index) => index + 1);
  }

  async function handleFinish(managerPin: string) {
    const found = readErrors(onboardingPinSchema, { managerPin });
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setSubmitting(true);
    try {
      const result = await completeOnboardingAction({ ...form, managerPin });
      if (!result.ok) {
        setErrors({ managerPin: result.error });
        setSubmitting(false);
        return;
      }
      router.push(result.redirectTo);
      router.refresh();
    } catch {
      setErrors({ managerPin: "No pudimos guardar. Revisa tu conexión e intenta de nuevo." });
      setSubmitting(false);
    }
  }

  return (
    <GlassPanel plane={2} radius="window" className="flex w-full max-w-lg flex-col gap-6 p-6 sm:p-8">
      <div className="flex items-center justify-between gap-4">
        <DolphinLogo size="md" />
        <span className="text-sm tabular-nums text-[var(--ink-muted)]">
          {t("onboarding.stepProgress", { current: stepIndex + 1, total: STEPS.length })}
        </span>
      </div>

      {step === "pin" ? (
        <div className="flex flex-col items-center gap-5">
          <PinPad
            title="Crea tu PIN"
            subtitle="De 4 a 6 números. Con él entras rápido en cualquier equipo de tu restaurante."
            value={form.managerPin}
            onValueChange={(managerPin) => update({ managerPin })}
            onComplete={handleFinish}
            loading={submitting}
            error={errors.managerPin}
            submitLabel="Empezar"
            clearLabel={esMxMessages.pinPad.clear}
            backspaceLabel={esMxMessages.pinPad.backspace}
          />
          <Button type="button" variant="ghost" disabled={submitting} onClick={goBack}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {esMxMessages.common.back}
          </Button>
        </div>
      ) : (
        <form key={step} onSubmit={handleNext} noValidate className="flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            {step === "name" ? (
              <p className="text-sm text-[var(--ink-secondary)]">Hola, {userName}</p>
            ) : null}
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
              {HEADINGS[step].title}
            </h1>
            <p className="text-sm text-[var(--ink-secondary)]">{HEADINGS[step].hint}</p>
          </div>

          {step === "name" ? (
            <FormField label="Nombre" error={errors.restaurantName}>
              <Input
                autoFocus
                placeholder={esMxMessages.onboarding.restaurantNamePlaceholder}
                value={form.restaurantName}
                onChange={(event) => update({ restaurantName: event.target.value })}
              />
            </FormField>
          ) : null}

          {step === "service" ? (
            <fieldset className="flex flex-col gap-2">
              <legend className="sr-only">{HEADINGS.service.title}</legend>
              {SERVICE_CHOICES.map((choice) => {
                const checked = form.serviceStyles.includes(choice.id);
                return (
                  <label
                    key={choice.id}
                    className={cn(
                      "flex min-h-16 cursor-pointer items-center gap-4 rounded-[var(--radius-control)] border px-4 py-3",
                      "focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--accent-primary)]",
                      checked
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]"
                        : "border-[var(--border-subtle)]",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleService(choice.id)}
                      className="h-5 w-5 shrink-0 accent-[var(--accent-primary)]"
                    />
                    <span className="flex flex-col">
                      <span className="text-base font-medium text-[var(--ink-primary)]">
                        {choice.title}
                      </span>
                      <span className="text-sm text-[var(--ink-secondary)]">
                        {choice.description}
                      </span>
                    </span>
                  </label>
                );
              })}
              {errors.serviceStyles ? (
                <p role="alert" className="text-sm text-[var(--status-danger)]">
                  {errors.serviceStyles}
                </p>
              ) : null}
            </fieldset>
          ) : null}

          {step === "branch" ? (
            <>
              <FormField label="Código postal" error={errors.postalCode}>
                <Input
                  autoFocus
                  tabularNums
                  inputMode="numeric"
                  maxLength={5}
                  placeholder="06700"
                  value={form.postalCode}
                  onChange={(event) =>
                    update({ postalCode: event.target.value.replace(/\D/g, "").slice(0, 5) })
                  }
                />
              </FormField>
              <FormField label="Dirección (opcional)" error={errors.address}>
                <Input
                  placeholder={esMxMessages.onboarding.branchAddressPlaceholder}
                  value={form.address}
                  onChange={(event) => update({ address: event.target.value })}
                />
              </FormField>
              <SettingRow
                label="Cobro IVA de frontera (8%)"
                description="Solo si tienes el estímulo fiscal de zona fronteriza."
                checked={form.taxZone === "BORDER_8"}
                onCheckedChange={(isBorder) =>
                  update({ taxZone: isBorder ? "BORDER_8" : "GENERAL_16" })
                }
              />
            </>
          ) : null}

          <div className="flex items-center justify-between gap-3">
            {stepIndex > 0 ? (
              <Button type="button" variant="ghost" className="-ml-3" onClick={goBack}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                {esMxMessages.common.back}
              </Button>
            ) : (
              <span />
            )}
            <Button type="submit" variant="primary" size="lg">
              Continuar
            </Button>
          </div>
        </form>
      )}
    </GlassPanel>
  );
}
