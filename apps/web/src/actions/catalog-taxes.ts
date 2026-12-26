"use server";

import { createId, withTenantTransaction } from "@dolphin/db";
import { DEFAULT_MEXICAN_TAXES } from "@/lib/branch-setup";
import {
  toggleTaxActiveSchema,
  upsertTaxSchema,
  type ToggleTaxActiveInput,
  type UpsertTaxInput,
} from "@/schemas/catalog";
import {
  authorizeCatalogAction,
  isPrismaUniqueError,
  revalidateCatalogPaths,
  writeCatalogAuditLog,
  type CatalogActionResult,
} from "./catalog-shared";

export async function upsertTaxAction(
  rawInput: UpsertTaxInput,
): Promise<CatalogActionResult<{ taxId: string }>> {
  const parsed = upsertTaxSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa los datos del impuesto" };
  }

  const auth = await authorizeCatalogAction("manage", "No tienes permisos para administrar impuestos");
  if (!auth.ok) return auth;
  const { ctx } = auth;

  const data = parsed.data;
  try {
    const saved = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const fields = {
        code: data.code,
        name: data.name,
        receiptLabel: data.receiptLabel,
        taxCategory: data.taxCategory,
        rateBps: data.rateBps,
        priceInclude: data.priceInclude,
        includeBaseAmount: data.includeBaseAmount,
        isBaseAffected: data.isBaseAffected,
        sequence: data.sequence,
        satTaxCode: data.satTaxCode,
        satFactorType: data.satFactorType,
        isActive: data.isActive,
      };

      const tax = data.id
        ? await tx.tax.update({ where: { id: data.id }, data: fields, select: { id: true } })
        : await tx.tax.create({
            data: { id: createId(), organizationId: ctx.organization.id, ...fields },
            select: { id: true },
          });

      await writeCatalogAuditLog(tx, ctx, {
        action: data.id ? "catalog.tax_updated" : "catalog.tax_created",
        entityType: "Tax",
        entityId: tax.id,
        metadata: { code: data.code, rateBps: data.rateBps, taxCategory: data.taxCategory },
      });

      return tax;
    });

    revalidateCatalogPaths();
    return { ok: true, data: { taxId: saved.id } };
  } catch (error) {
    if (isPrismaUniqueError(error)) {
      return { ok: false, error: `Ya existe un impuesto con el código "${data.code}"` };
    }
    return { ok: false, error: "No pudimos guardar el impuesto" };
  }
}

export async function toggleTaxActiveAction(
  rawInput: ToggleTaxActiveInput,
): Promise<CatalogActionResult<{ taxId: string; isActive: boolean }>> {
  const parsed = toggleTaxActiveSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Solicitud inválida" };
  }

  const auth = await authorizeCatalogAction("manage", "No tienes permisos para actualizar impuestos");
  if (!auth.ok) return auth;
  const { ctx } = auth;

  const { taxId, isActive } = parsed.data;
  try {
    const updated = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const tax = await tx.tax.update({
        where: { id: taxId },
        data: { isActive },
        select: { id: true, code: true, isActive: true },
      });

      await writeCatalogAuditLog(tx, ctx, {
        action: isActive ? "catalog.tax_activated" : "catalog.tax_deactivated",
        entityType: "Tax",
        entityId: tax.id,
        metadata: { code: tax.code, isActive },
      });

      return tax;
    });

    revalidateCatalogPaths();
    return { ok: true, data: { taxId: updated.id, isActive: updated.isActive } };
  } catch {
    return { ok: false, error: "No pudimos actualizar el estado del impuesto" };
  }
}

export async function seedDefaultMexicanTaxesAction(): Promise<
  CatalogActionResult<{ createdCount: number }>
> {
  const auth = await authorizeCatalogAction("manage", "No tienes permisos para configurar impuestos");
  if (!auth.ok) return auth;
  const { ctx } = auth;

  try {
    const createdCount = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const existing = await tx.tax.findMany({ select: { code: true } });
      const existingCodes = new Set(existing.map((t) => t.code));
      let inserted = 0;

      for (const preset of DEFAULT_MEXICAN_TAXES) {
        if (existingCodes.has(preset.code)) continue;
        const created = await tx.tax.create({
          data: {
            id: createId(),
            organizationId: ctx.organization.id,
            ...preset,
            isActive: true,
          },
          select: { id: true },
        });
        await writeCatalogAuditLog(tx, ctx, {
          action: "catalog.tax_created",
          entityType: "Tax",
          entityId: created.id,
          metadata: { code: preset.code, rateBps: preset.rateBps },
        });
        inserted += 1;
      }
      return inserted;
    });

    revalidateCatalogPaths();
    return { ok: true, data: { createdCount } };
  } catch {
    return { ok: false, error: "No pudimos cargar los impuestos predeterminados" };
  }
}
