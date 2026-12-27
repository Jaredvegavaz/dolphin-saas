"use client";

import { useState, type FormEvent } from "react";
import { SAT_REGIMEN_FISCAL_CODES } from "@dolphin/domain";
import {
  Button,
  FormField,
  GlassPanel,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from "@dolphin/ui";
import { upsertFiscalConfigAction } from "@/actions/finance-fiscal-config";
import { isCfdiAvailable } from "@/lib/cfdi-availability";
import { esMxMessages } from "@/lib/i18n";
import {
  SAT_REGIMEN_FISCAL_LABELS,
  type CfdiPacProviderValue,
} from "@/schemas/finance";
import type { FiscalConfigDto } from "./types";

interface FiscalConfigCardProps {
  fiscalConfig: FiscalConfigDto | null;
  orgHint: {
    rfc: string | null;
    legalName: string | null;
    regimenFiscal: string | null;
  };
  defaultZip: string | null;
  onSaved: (config: FiscalConfigDto) => void;
}

/** The restaurant's tax data, as the SAT has it. */
export function FiscalConfigForm({
  fiscalConfig,
  orgHint,
  defaultZip,
  onSaved,
}: FiscalConfigCardProps) {
  const [rfc, setRfc] = useState(fiscalConfig?.rfc ?? orgHint.rfc ?? "");
  const [legalName, setLegalName] = useState(
    fiscalConfig?.legalName ?? orgHint.legalName ?? "",
  );
  const [regimenFiscal, setRegimenFiscal] = useState<
    (typeof SAT_REGIMEN_FISCAL_CODES)[number]
  >(() => {
    const candidate = fiscalConfig?.regimenFiscal ?? orgHint.regimenFiscal ?? "601";
    return (SAT_REGIMEN_FISCAL_CODES as readonly string[]).includes(candidate)
      ? (candidate as (typeof SAT_REGIMEN_FISCAL_CODES)[number])
      : "601";
  });
  const [expeditionZip, setExpeditionZip] = useState(
    fiscalConfig?.expeditionZip ?? defaultZip ?? "",
  );
  const [pacProvider, setPacProvider] = useState<CfdiPacProviderValue>(
    fiscalConfig?.pacProvider ?? "SANDBOX",
  );
  const [defaultSerie, setDefaultSerie] = useState(
    fiscalConfig?.defaultSerie ?? "A",
  );
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const res = await upsertFiscalConfigAction({
        rfc,
        legalName,
        regimenFiscal,
        expeditionZip,
        pacProvider,
        defaultSerie,
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      toast.success(esMxMessages.cfdi.issuer.saved);
      onSaved(res.data);
    } finally {
      setSaving(false);
    }
  }

  return (
      <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
        <FormField label={esMxMessages.cfdi.issuer.rfc} required>
          <Input
            value={rfc}
            onChange={(e) => setRfc(e.target.value.toUpperCase())}
            placeholder="CMA240101AB1"
            className="uppercase"
            required
          />
        </FormField>

        <FormField
          label={esMxMessages.cfdi.issuer.legalName}
          hint="Como aparece en tu constancia del SAT."
          required
        >
          <Input
            value={legalName}
            onChange={(e) => setLegalName(e.target.value)}
            placeholder="Operadora Gastronómica S.A. de C.V."
            required
          />
        </FormField>

        <FormField label={esMxMessages.cfdi.issuer.taxRegime} required>
          <Select
            value={regimenFiscal}
            onValueChange={(v) =>
              setRegimenFiscal(v as (typeof SAT_REGIMEN_FISCAL_CODES)[number])
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SAT_REGIMEN_FISCAL_CODES.map((code) => (
                <SelectItem key={code} value={code}>
                  {SAT_REGIMEN_FISCAL_LABELS[code]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>

        <FormField label={esMxMessages.cfdi.issuer.expeditionZip} required>
          <Input
            value={expeditionZip}
            onChange={(e) => setExpeditionZip(e.target.value)}
            placeholder="06700"
            maxLength={5}
            inputMode="numeric"
            className="tabular-nums"
            required
          />
        </FormField>

        {isCfdiAvailable() ? (
          <>
            <FormField label={esMxMessages.cfdi.issuer.pacProvider} required>
              <Select
                value={pacProvider}
                onValueChange={(v) => setPacProvider(v as CfdiPacProviderValue)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="SANDBOX">{esMxMessages.cfdi.issuer.pacSandbox}</SelectItem>
                  <SelectItem value="FACTURAMA">
                    {esMxMessages.cfdi.issuer.pacFacturama}
                  </SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label={esMxMessages.cfdi.issuer.series} required>
              <Input
                value={defaultSerie}
                onChange={(e) => setDefaultSerie(e.target.value.toUpperCase())}
                placeholder="A"
                maxLength={10}
                className="uppercase"
                required
              />
            </FormField>
          </>
        ) : null}

        <Button
          type="submit"
          variant={isCfdiAvailable() ? "primary" : "brand"}
          loading={saving}
          className="self-start justify-self-start"
        >
          {esMxMessages.cfdi.issuer.saveConfig}
        </Button>
      </form>
  );
}

export function FiscalConfigCard(props: FiscalConfigCardProps) {
  const { fiscalConfig } = props;
  return (
    <GlassPanel plane={1} radius="card" className="flex flex-col gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-[var(--ink-primary)]">
          {esMxMessages.cfdi.issuer.title}
        </h2>
        {fiscalConfig ? (
          <p className="tabular-nums text-sm text-[var(--ink-secondary)]">
            Sigue la factura {fiscalConfig.defaultSerie}-{fiscalConfig.nextFolio}
          </p>
        ) : null}
      </div>
      <FiscalConfigForm {...props} />
    </GlassPanel>
  );
}
