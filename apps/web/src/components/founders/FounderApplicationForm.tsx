"use client";

import { useState, type FormEvent } from "react";
import { Button, Checkbox, FormField, Input, Textarea } from "@dolphin/ui";
import { submitFounderApplicationAction } from "@/actions/founders";
import { PrivacyNote } from "@/components/marketing/PrivacyNote";
import { founderApplicationSchema } from "@/schemas/founders";

const EMPTY = {
  restaurantName: "",
  contactName: "",
  phone: "",
  email: "",
  city: "",
  branchCount: "1",
  currentSystem: "",
  notes: "",
};

type FieldName = keyof typeof EMPTY;

export function FounderApplicationForm() {
  const [values, setValues] = useState(EMPTY);
  const [acceptsTerms, setAcceptsTerms] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const bind = (name: FieldName) => ({
    name,
    value: values[name],
    disabled: submitting,
    onChange: (event: { target: { value: string } }) =>
      setValues((current) => ({ ...current, [name]: event.target.value })),
  });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const input = { ...values, acceptsTerms: acceptsTerms as true };
    const parsed = founderApplicationSchema.safeParse(input);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      setErrors(next);
      const firstInvalid = Object.keys(next)[0];
      const field = firstInvalid && event.currentTarget.elements.namedItem(firstInvalid);
      if (field instanceof HTMLElement) field.focus();
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const result = await submitFounderApplicationAction(input);
      if (result.ok) setSent(true);
      else setFormError(result.error);
    } catch {
      setFormError("No pudimos enviar tu solicitud. Revisa tu conexión e intenta de nuevo.");
    } finally {
      setSubmitting(false);
    }
  }

  if (sent) {
    return (
      <div role="status" className="flex flex-col gap-2">
        <h2 className="text-2xl font-medium tracking-[-0.02em] text-[var(--ink-primary)]">
          Recibimos tu solicitud
        </h2>
        <p className="text-base leading-relaxed text-[var(--ink-secondary)]">
          La vamos a revisar y te escribimos por WhatsApp. Si tienes un lugar, te mandamos un código
          para crear tu cuenta con el correo que nos diste.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <h2 className="text-2xl font-medium tracking-[-0.02em] text-[var(--ink-primary)]">
        Solicita tu lugar
      </h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Nombre del restaurante" error={errors.restaurantName} required>
          <Input {...bind("restaurantName")} autoComplete="organization" />
        </FormField>
        <FormField label="Tu nombre" error={errors.contactName} required>
          <Input {...bind("contactName")} autoComplete="name" />
        </FormField>
        <FormField label="WhatsApp" hint="10 dígitos" error={errors.phone} required>
          <Input {...bind("phone")} type="tel" inputMode="tel" autoComplete="tel" />
        </FormField>
        <FormField label="Correo electrónico" error={errors.email} required>
          <Input {...bind("email")} type="email" autoComplete="email" />
        </FormField>
        <FormField label="Ciudad" error={errors.city} required>
          <Input {...bind("city")} autoComplete="address-level2" />
        </FormField>
        <FormField label="¿Cuántas sucursales tienes?" error={errors.branchCount} required>
          <Input {...bind("branchCount")} type="number" inputMode="numeric" min={1} />
        </FormField>
      </div>
      <FormField
        label="¿Con qué cobras hoy?"
        hint="Por ejemplo: otro sistema, Excel o libreta"
        error={errors.currentSystem}
      >
        <Input {...bind("currentSystem")} />
      </FormField>
      <FormField label="¿Qué te gustaría resolver primero?" error={errors.notes}>
        <Textarea {...bind("notes")} rows={3} />
      </FormField>

      <div className="flex flex-col gap-1">
        <label className="flex cursor-pointer items-start gap-3 py-2 text-sm leading-relaxed text-[var(--ink-primary)]">
          <Checkbox
            name="acceptsTerms"
            checked={acceptsTerms}
            onCheckedChange={(checked) => setAcceptsTerms(checked === true)}
            disabled={submitting}
            aria-invalid={errors.acceptsTerms ? true : undefined}
            aria-describedby={errors.acceptsTerms ? "acepta-error" : undefined}
            className="mt-0.5 shrink-0"
          />
          <span>
            Leí las condiciones de esta página. Entiendo que Dolphin es nuevo, que puede fallar y que
            todavía no factura. Acepto que me contacten sobre mi solicitud.
          </span>
        </label>
        {errors.acceptsTerms ? (
          <p id="acepta-error" role="alert" className="text-xs font-medium text-[var(--status-danger)]">
            {errors.acceptsTerms}
          </p>
        ) : null}
      </div>

      <PrivacyNote
        data="tu nombre, WhatsApp, correo, ciudad y lo que nos cuentes de tu restaurante"
        purpose="revisar tu solicitud y contactarte"
      />

      {formError ? (
        <p role="alert" className="text-sm font-medium text-[var(--status-danger)]">
          {formError}
        </p>
      ) : null}
      <Button type="submit" variant="primary" size="lg" loading={submitting}>
        Enviar solicitud
      </Button>
    </form>
  );
}
