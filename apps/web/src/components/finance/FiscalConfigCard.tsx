"use client";

import { useState, type FormEvent } from "react";
import { Building2, Save } from "lucide-react";
import { SAT_REGIMEN_FISCAL_CODES } from "@dolphin/domain";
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

export function FiscalConfigCard({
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
    <GlassPanel plane={1} radius="card" className="flex flex-col gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Building2
            className="h-4 w-4 text-[var(--accent-secondary)]"
            aria-hidden="true"
          />
          <h2 className="text-base font-semibold text-[var(--ink-primary)]">
            {esMxMessages.cfdi.issuer.title}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant={fiscalConfig ? "available" : "warning"} size="sm">
            {fiscalConfig ? "Configurado" : "Pendiente de configurar"}
          </Badge>
          {fiscalConfig ? (
            <Badge variant="neutral" size="sm">
              <span className="tabular-nums">
                Folio sig.: {fiscalConfig.defaultSerie}-{fiscalConfig.nextFolio}
              </span>
            </Badge>
          ) : null}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-3.5 md:grid-cols-3">
        <FormField label={esMxMessages.cfdi.issuer.rfc} required>
          <Input
            value={rfc}
            onChange={(e) => setRfc(e.target.value.toUpperCase())}
            placeholder="CMA240101AB1"
            className="font-mono uppercase"
            required
          />
        </FormField>

        <FormField
          label={esMxMessages.cfdi.issuer.legalName}
          className="md:col-span-2"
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
            className="font-mono tabular-nums"
            required
          />
        </FormField>

        <div className="grid grid-cols-2 gap-3">
          {isCfdiAvailable() ? (
            <FormField label={esMxMessages.cfdi.issuer.pacProvider} required>
              <Select
                value={pacProvider}
                onValueChange={(v) => setPacProvider(v as CfdiPacProviderValue)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="SANDBOX">
                    {esMxMessages.cfdi.issuer.pacSandbox}
                  </SelectItem>
                  <SelectItem value="FACTURAMA">
                    {esMxMessages.cfdi.issuer.pacFacturama}
                  </SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          ) : null}

          <FormField label={esMxMessages.cfdi.issuer.series} required>
            <Input
              value={defaultSerie}
              onChange={(e) => setDefaultSerie(e.target.value.toUpperCase())}
              placeholder="A"
              maxLength={10}
              className="font-mono uppercase"
              required
            />
          </FormField>
        </div>

        <div className="flex justify-end md:col-span-3">
          <Button type="submit" variant="primary" size="md" loading={saving}>
            <Save className="h-4 w-4" aria-hidden="true" />
            {esMxMessages.cfdi.issuer.saveConfig}
          </Button>
        </div>
      </form>
    </GlassPanel>
  );
}
