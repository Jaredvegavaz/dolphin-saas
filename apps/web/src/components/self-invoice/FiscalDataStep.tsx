"use client";

import type { FormEvent } from "react";
import { ArrowLeft, Calendar, CheckCircle2, FileText, Store } from "lucide-react";
import { validateMxRfc } from "@dolphin/domain";
import {
  Badge,
  Button,
  FormField,
  GlassPanel,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
} from "@dolphin/ui";
import { formatMxn } from "@/components/pos/types";
import { esMxMessages } from "@/lib/i18n";
import {
  SAT_REGIMEN_OPTIONS,
  SAT_USO_CFDI_OPTIONS,
  formatMxDateTime,
  getSatFormaPagoLabel,
} from "./sat-catalogs";
import type { SelfInvoiceOrderPreviewDto } from "./types";

export interface FiscalFormValues {
  rfc: string;
  legalName: string;
  fiscalZip: string;
  regimenFiscal: string;
  usoCfdi: string;
  emailForCfdi: string;
}

export interface FiscalDataStepProps {
  preview: SelfInvoiceOrderPreviewDto;
  values: FiscalFormValues;
  onChange: <K extends keyof FiscalFormValues>(
    field: K,
    value: FiscalFormValues[K],
  ) => void;
  onBack: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  isSubmitting: boolean;
  errorMessage: string | null;
  fieldErrors: Record<string, string>;
}

export function FiscalDataStep({
  preview,
  values,
  onChange,
  onBack,
  onSubmit,
  isSubmitting,
  errorMessage,
  fieldErrors,
}: FiscalDataStepProps) {
  const formCopy = esMxMessages.selfInvoice.form;
  const rfcTrimmed = values.rfc.trim().toUpperCase();
  const rfcValidation =
    rfcTrimmed.length >= 12 ? validateMxRfc(rfcTrimmed) : null;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <GlassPanel
        plane={1}
        radius="sheet"
        className="flex flex-col gap-4 p-5 sm:p-6 lg:col-span-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--ink-secondary)]">
              <Store className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" strokeWidth={1.5} aria-hidden="true" />
              <span>{preview.organizationName}</span>
            </div>
            <h2 className="mt-1 text-base font-medium text-[var(--ink-primary)]">
              {preview.branchName}
            </h2>
            <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
              <Calendar className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
              <span>{formatMxDateTime(preview.paidAtIso)}</span>
            </p>
          </div>
          <Badge variant="available" dot>
            Ticket {preview.ticketCode}
          </Badge>
        </div>

        <Separator />

        <div className="flex flex-col gap-2.5">
          <p className="text-xs font-medium text-[var(--ink-secondary)]">
            Conceptos del consumo ({preview.orderNumber})
          </p>
          <ul className="flex flex-col gap-2 text-sm">
            {preview.items.map((item, index) => (
              <li
                key={`${item.description}-${index}`}
                className="flex items-start justify-between gap-3"
              >
                <span className="text-[var(--ink-primary)]">
                  <span className="tabular-nums font-medium text-[var(--ink-secondary)]">
                    {item.quantity}×
                  </span>{" "}
                  {item.description}
                </span>
                <span className="tabular-nums shrink-0 font-medium text-[var(--ink-primary)]">
                  {formatMxn(item.subtotalInclCents)}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <Separator />

        <dl className="flex flex-col gap-1.5 text-sm">
          <div className="flex items-center justify-between text-[var(--ink-secondary)]">
            <dt>Subtotal sin IVA</dt>
            <dd className="tabular-nums">{formatMxn(preview.subtotalExclCents)}</dd>
          </div>
          <div className="flex items-center justify-between text-[var(--ink-secondary)]">
            <dt>IVA trasladado</dt>
            <dd className="tabular-nums">{formatMxn(preview.taxCents)}</dd>
          </div>
          {preview.tipCents > 0 ? (
            <div className="flex items-center justify-between text-[var(--ink-secondary)]">
              <dt>Propina</dt>
              <dd className="tabular-nums">{formatMxn(preview.tipCents)}</dd>
            </div>
          ) : null}
          <div className="mt-1 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2 text-base font-medium text-[var(--ink-primary)]">
            <dt>Total pagado</dt>
            <dd className="tabular-nums">{formatMxn(preview.totalCents)}</dd>
          </div>
          <div className="flex items-center justify-between pt-1 text-xs text-[var(--ink-muted)]">
            <dt>Forma de pago</dt>
            <dd>{getSatFormaPagoLabel(preview.formaPagoCode)}</dd>
          </div>
        </dl>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onBack}
          disabled={isSubmitting}
          className="mt-auto self-start"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          <span>Cambiar de ticket</span>
        </Button>
      </GlassPanel>

      <GlassPanel
        plane={2}
        radius="sheet"
        className="p-6 sm:p-7 lg:col-span-7"
      >
        <div className="mb-5 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium text-[var(--ink-primary)]">
              {formCopy.title}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              Captura los datos exactamente como aparecen en tu Constancia de
              Situación Fiscal (CSF).
            </p>
          </div>
          {rfcValidation?.isValid && !rfcValidation.isGenericPublic ? (
            <Badge variant="available" size="sm">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {rfcValidation.personType === "MORAL"
                  ? "Persona Moral"
                  : "Persona Física"}
              </span>
            </Badge>
          ) : null}
        </div>

        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <FormField
                label={formCopy.rfc}
                required
                error={fieldErrors.rfc}
                hint="12 caracteres (Moral) o 13 caracteres (Física)"
              >
                <Input
                  name="rfc"
                  value={values.rfc}
                  onChange={(e) =>
                    onChange(
                      "rfc",
                      e.target.value.toUpperCase().replace(/[^A-ZÑ&0-9]/g, ""),
                    )
                  }
                  maxLength={13}
                  placeholder="Ej. GODE561231GR8"
                  className="font-mono uppercase"
                  autoComplete="off"
                />
              </FormField>
            </div>

            <FormField
              label={formCopy.zipCode}
              required
              error={fieldErrors.fiscalZip}
              hint="5 dígitos de tu CSF"
            >
              <Input
                name="fiscalZip"
                inputMode="numeric"
                maxLength={5}
                value={values.fiscalZip}
                onChange={(e) =>
                  onChange("fiscalZip", e.target.value.replace(/\D/g, ""))
                }
                placeholder="06700"
                tabularNums
              />
            </FormField>
          </div>

          <FormField
            label={formCopy.legalName}
            required
            error={fieldErrors.legalName}
            hint="Sin régimen societario (sin S.A. de C.V.), en mayúsculas según CFDI 4.0"
          >
            <Input
              name="legalName"
              value={values.legalName}
              onChange={(e) =>
                onChange("legalName", e.target.value.toUpperCase())
              }
              placeholder="Ej. OPERADORA GASTRONOMICA EJEMPLO"
              className="uppercase"
              autoComplete="organization"
            />
          </FormField>

          <FormField
            label={formCopy.taxRegime}
            required
            error={fieldErrors.regimenFiscal}
          >
            <Select
              value={values.regimenFiscal}
              onValueChange={(value) => onChange("regimenFiscal", value)}
            >
              <SelectTrigger aria-label={formCopy.taxRegime}>
                <SelectValue placeholder="Selecciona tu régimen fiscal SAT" />
              </SelectTrigger>
              <SelectContent>
                {SAT_REGIMEN_OPTIONS.map((opt) => (
                  <SelectItem key={opt.code} value={opt.code}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              label={formCopy.cfdiUse}
              required
              error={fieldErrors.usoCfdi}
            >
              <Select
                value={values.usoCfdi}
                onValueChange={(value) => onChange("usoCfdi", value)}
              >
                <SelectTrigger aria-label={formCopy.cfdiUse}>
                  <SelectValue placeholder="Selecciona Uso de CFDI" />
                </SelectTrigger>
                <SelectContent>
                  {SAT_USO_CFDI_OPTIONS.map((opt) => (
                    <SelectItem key={opt.code} value={opt.code}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField
              label={formCopy.email}
              required
              error={fieldErrors.emailForCfdi}
            >
              <Input
                name="emailForCfdi"
                type="email"
                value={values.emailForCfdi}
                onChange={(e) => onChange("emailForCfdi", e.target.value)}
                placeholder="facturas@tuempresa.mx"
                autoComplete="email"
              />
            </FormField>
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-[var(--radius-control)] border border-[var(--status-danger)] bg-[var(--status-danger-soft)] px-4 py-3 text-sm font-medium text-[var(--ink-primary)]"
            >
              {errorMessage}
            </div>
          ) : null}

          <div className="flex justify-end pt-2">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={isSubmitting}
              className="w-full sm:w-auto"
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              <span>
                {isSubmitting ? formCopy.generating : formCopy.submit}
              </span>
            </Button>
          </div>
        </form>
      </GlassPanel>
    </div>
  );
}
