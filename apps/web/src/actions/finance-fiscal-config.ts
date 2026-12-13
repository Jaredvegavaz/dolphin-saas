"use server";

import { PacProvider, createId, withTenantTransaction } from "@dolphin/db";
import type { FiscalConfigDto } from "@/components/finance/types";
import { requireTenantContext } from "@/lib/session";
import {
  fiscalConfigUpsertSchema,
  type FiscalConfigUpsertInput,
} from "@/schemas/finance";
import {
  canManageFinanceContext,
  revalidateFinancePaths,
  serializeFiscalConfig,
  writeFinanceAuditLog,
  type FinanceActionResult,
} from "./finance-shared";

export async function upsertFiscalConfigAction(
  rawInput: FiscalConfigUpsertInput,
): Promise<FinanceActionResult<FiscalConfigDto>> {
  const parsed = fiscalConfigUpsertSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Revisa los datos fiscales",
    };
  }

  const ctx = await requireTenantContext();
  if (!canManageFinanceContext(ctx)) {
    return {
      ok: false,
      error: "No cuentas con permiso para editar la configuración fiscal",
    };
  }

  const data = parsed.data;
  const pacProvider =
    data.pacProvider === "FACTURAMA"
      ? PacProvider.FACTURAMA
      : PacProvider.SANDBOX;

  try {
    const saved = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const config = await tx.fiscalConfig.upsert({
        where: { organizationId: ctx.organization.id },
        update: {
          rfc: data.rfc,
          legalName: data.legalName,
          regimenFiscal: data.regimenFiscal,
          expeditionZip: data.expeditionZip,
          pacProvider,
          pacSandboxMode: pacProvider === PacProvider.SANDBOX,
          defaultSerie: data.defaultSerie,
        },
        create: {
          id: createId(),
          organizationId: ctx.organization.id,
          rfc: data.rfc,
          legalName: data.legalName,
          regimenFiscal: data.regimenFiscal,
          expeditionZip: data.expeditionZip,
          pacProvider,
          pacSandboxMode: pacProvider === PacProvider.SANDBOX,
          defaultSerie: data.defaultSerie,
          nextFolio: 1,
        },
      });

      await tx.organization.update({
        where: { id: ctx.organization.id },
        data: {
          rfc: data.rfc,
          legalName: data.legalName,
          regimenFiscal: data.regimenFiscal,
        },
      });

      await writeFinanceAuditLog(tx, ctx, {
        action: "finance.fiscal_config_updated",
        entityType: "FiscalConfig",
        entityId: config.id,
        metadata: {
          rfc: data.rfc,
          regimenFiscal: data.regimenFiscal,
          expeditionZip: data.expeditionZip,
          pacProvider: data.pacProvider,
        },
      });

      return serializeFiscalConfig(config);
    });

    revalidateFinancePaths();
    return { ok: true, data: saved };
  } catch {
    return { ok: false, error: "No pudimos guardar la configuración fiscal" };
  }
}
