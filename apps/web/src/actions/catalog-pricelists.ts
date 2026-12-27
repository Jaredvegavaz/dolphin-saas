"use server";

import { createId, withTenantTransaction } from "@dolphin/db";
import {
  upsertPricelistSchema,
  type UpsertPricelistInput,
} from "@/schemas/catalog";
import {
  authorizeCatalogAction,
  isPrismaUniqueError,
  parseBranchDateTime,
  revalidateCatalogPaths,
  writeCatalogAuditLog,
  type CatalogActionResult,
} from "./catalog-shared";

export async function upsertPricelistAction(
  rawInput: UpsertPricelistInput,
): Promise<CatalogActionResult<{ pricelistId: string }>> {
  const parsed = upsertPricelistSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa la lista de precios" };
  }

  const auth = await authorizeCatalogAction("manage", "No tienes permisos para administrar listas de precios");
  if (!auth.ok) return auth;
  const { ctx } = auth;

  const data = parsed.data;
  const branchTimezone =
    ctx.locations.find((l) => l.id === data.locationId)?.timezone ??
    ctx.location.timezone;

  try {
    const saved = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const pricelist = data.id
        ? await tx.pricelist.update({
            where: { id: data.id },
            data: { name: data.name, locationId: data.locationId, isActive: data.isActive },
            select: { id: true },
          })
        : await tx.pricelist.create({
            data: {
              id: createId(),
              organizationId: ctx.organization.id,
              locationId: data.locationId,
              name: data.name,
              isActive: data.isActive,
            },
            select: { id: true },
          });

      await tx.pricelistRule.deleteMany({ where: { pricelistId: pricelist.id } });
      await tx.pricelistRule.createMany({
        data: data.rules.map((rule) => ({
          id: createId(),
          organizationId: ctx.organization.id,
          pricelistId: pricelist.id,
          scope: rule.scope,
          targetId: rule.scope === "ALL" ? null : rule.targetId,
          minQty: rule.minQty.toString(),
          startsAt: parseBranchDateTime(rule.startsAt, branchTimezone),
          endsAt: parseBranchDateTime(rule.endsAt, branchTimezone),
          computeType: rule.computeType,
          fixedPriceCents: rule.computeType === "FIXED" ? rule.fixedPriceCents : null,
          discountBps: rule.computeType === "PERCENT_DISCOUNT" ? rule.discountBps : null,
          isActive: rule.isActive,
        })),
      });

      await writeCatalogAuditLog(tx, ctx, {
        action: data.id ? "catalog.pricelist_updated" : "catalog.pricelist_created",
        entityType: "Pricelist",
        entityId: pricelist.id,
        locationId: data.locationId ?? ctx.location.id,
        metadata: { name: data.name, locationId: data.locationId, ruleCount: data.rules.length },
      });

      return pricelist;
    });

    revalidateCatalogPaths();
    return { ok: true, data: { pricelistId: saved.id } };
  } catch (error) {
    if (isPrismaUniqueError(error)) {
      return { ok: false, error: `Ya existe una lista llamada "${data.name}"` };
    }
    return { ok: false, error: "No pudimos guardar la lista de precios" };
  }
}
