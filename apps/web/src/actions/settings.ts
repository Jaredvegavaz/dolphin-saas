"use server";

import { revalidatePath } from "next/cache";
import { createId, hasMemberPermission, withTenantTransaction } from "@dolphin/db";
import { ensureBorderFiscalPosition } from "@/lib/branch-setup";
import {
  createPaymentMethodSchema,
  PAYMENT_KINDS,
  setRestaurantFeatureSchema,
  updateBranchSettingsSchema,
  updatePaymentMethodSchema,
  updateRegisterSettingsSchema,
  updateTicketSettingsSchema,
  type CreatePaymentMethodInput,
  type SetRestaurantFeatureInput,
  type UpdateBranchSettingsInput,
  type UpdatePaymentMethodInput,
  type UpdateRegisterSettingsInput,
  type UpdateTicketSettingsInput,
} from "@/schemas/settings";
import {
  authorizeCatalogAction,
  writeCatalogAuditLog,
  type CatalogActionResult,
} from "./catalog-shared";

const DENIED = "Solo el dueño o un gerente puede cambiar los ajustes";
const CHECK_FIELDS = "Revisa los datos";

export async function updateBranchSettingsAction(
  rawInput: UpdateBranchSettingsInput,
): Promise<CatalogActionResult> {
  const parsed = updateBranchSettingsSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? CHECK_FIELDS };
  }
  const auth = await authorizeCatalogAction("manage", DENIED);
  if (!auth.ok) return auth;
  const { ctx } = auth;
  const { organizationName, ...branch } = parsed.data;
  const renamesRestaurant = organizationName !== ctx.organization.name;
  if (renamesRestaurant && !hasMemberPermission(ctx.memberRole, "canManageTeam")) {
    return { ok: false, error: "Solo el dueño puede cambiar el nombre del restaurante" };
  }

  try {
    await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      await tx.location.update({ where: { id: ctx.location.id }, data: branch });
      if (renamesRestaurant) {
        await tx.organization.update({
          where: { id: ctx.organization.id },
          data: { name: organizationName },
        });
      }
      if (branch.taxZone !== ctx.location.taxZone) {
        // The register decides which IVA is charged, so it has to follow the branch.
        const defaultFiscalPositionId =
          branch.taxZone === "BORDER_8"
            ? await ensureBorderFiscalPosition(tx, ctx.organization.id)
            : null;
        await tx.posTerminalConfig.updateMany({
          where: { locationId: ctx.location.id },
          data: { defaultFiscalPositionId },
        });
      }
      await writeCatalogAuditLog(tx, ctx, {
        action: "location.settings_updated",
        entityType: "Location",
        entityId: ctx.location.id,
        metadata: { organizationName, ...branch },
      });
    });
    revalidatePath("/app", "layout");
    revalidatePath("/pos");
    return { ok: true, data: undefined };
  } catch {
    return { ok: false, error: "No pudimos guardar los datos de la sucursal" };
  }
}

/** Shows or puts away one part of Dolphin for the whole restaurant. Its data is never touched. */
export async function setRestaurantFeatureAction(
  rawInput: SetRestaurantFeatureInput,
): Promise<CatalogActionResult> {
  const parsed = setRestaurantFeatureSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: CHECK_FIELDS };
  const auth = await authorizeCatalogAction("manage", DENIED);
  if (!auth.ok) return auth;
  const { ctx } = auth;
  if (!hasMemberPermission(ctx.memberRole, "canManageTeam")) {
    return { ok: false, error: "Solo el dueño puede elegir las funciones del restaurante" };
  }
  const { feature, inUse } = parsed.data;

  try {
    await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const { hiddenFeatures } = await tx.organization.findUniqueOrThrow({
        where: { id: ctx.organization.id },
        select: { hiddenFeatures: true },
      });
      const others = hiddenFeatures.filter((hidden) => hidden !== feature);
      await tx.organization.update({
        where: { id: ctx.organization.id },
        data: { hiddenFeatures: inUse ? others : [...others, feature] },
      });
      await writeCatalogAuditLog(tx, ctx, {
        action: inUse ? "organization.feature_shown" : "organization.feature_hidden",
        entityType: "Organization",
        entityId: ctx.organization.id,
        metadata: { feature },
      });
    });
    revalidatePath("/app", "layout");
    revalidatePath("/pos");
    return { ok: true, data: undefined };
  } catch {
    return { ok: false, error: "No pudimos guardar el cambio" };
  }
}

export async function updateTicketSettingsAction(
  rawInput: UpdateTicketSettingsInput,
): Promise<CatalogActionResult> {
  const parsed = updateTicketSettingsSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? CHECK_FIELDS };
  }
  const auth = await authorizeCatalogAction("manage", DENIED);
  if (!auth.ok) return auth;
  const { ctx } = auth;

  try {
    await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      await tx.location.update({ where: { id: ctx.location.id }, data: parsed.data });
      await writeCatalogAuditLog(tx, ctx, {
        action: "location.ticket_updated",
        entityType: "Location",
        entityId: ctx.location.id,
        metadata: parsed.data,
      });
    });
    revalidatePath("/app/configuracion", "layout");
    return { ok: true, data: undefined };
  } catch {
    return { ok: false, error: "No pudimos guardar el ticket" };
  }
}

function revalidateCheckoutPaths(): void {
  revalidatePath("/app/configuracion", "layout");
  revalidatePath("/app/caja");
  revalidatePath("/pos");
}

export async function updateRegisterSettingsAction(
  rawInput: UpdateRegisterSettingsInput,
): Promise<CatalogActionResult> {
  const parsed = updateRegisterSettingsSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? CHECK_FIELDS };
  }
  const auth = await authorizeCatalogAction("manage", DENIED);
  if (!auth.ok) return auth;
  const { ctx } = auth;
  const { registerId, name, maxClosingDiffCents, voidNeedsManager } = parsed.data;
  const maxSoloDiscountBps = parsed.data.maxSoloDiscountPercent * 100;
  const tipPresetBps = [...new Set(parsed.data.tipPercents)]
    .sort((a, b) => a - b)
    .map((percent) => percent * 100);
  const data = {
    name,
    tipPresetBps,
    maxClosingDiffCents,
    voidNeedsManager,
    maxSoloDiscountBps,
  };

  try {
    const updated = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const { count } = await tx.posTerminalConfig.updateMany({
        where: { id: registerId, locationId: ctx.location.id },
        data,
      });
      if (count === 0) return false;
      await writeCatalogAuditLog(tx, ctx, {
        action: "pos_terminal.updated",
        entityType: "PosTerminalConfig",
        entityId: registerId,
        metadata: data,
      });
      return true;
    });
    if (!updated) return { ok: false, error: "Esa caja ya no existe en esta sucursal" };
    revalidateCheckoutPaths();
    return { ok: true, data: undefined };
  } catch {
    return { ok: false, error: "No pudimos guardar la caja" };
  }
}

export async function createPaymentMethodAction(
  rawInput: CreatePaymentMethodInput,
): Promise<CatalogActionResult> {
  const parsed = createPaymentMethodSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? CHECK_FIELDS };
  }
  const auth = await authorizeCatalogAction("manage", DENIED);
  if (!auth.ok) return auth;
  const { ctx } = auth;
  const { name, kind } = parsed.data;
  const { bucket, satFormaPagoCode } = PAYMENT_KINDS[kind];
  const locationId = ctx.location.id;

  try {
    const error = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const methods = await tx.paymentMethodConfig.findMany({
        where: { locationId },
        select: { name: true, sequence: true },
      });
      if (methods.some((method) => method.name.toLowerCase() === name.toLowerCase())) {
        return `Ya tienes una forma de pago llamada "${name}"`;
      }
      const created = await tx.paymentMethodConfig.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId,
          name,
          bucket,
          satFormaPagoCode,
          opensCashDrawer: bucket === "CASH",
          sequence: Math.max(0, ...methods.map((method) => method.sequence)) + 10,
        },
        select: { id: true },
      });
      await writeCatalogAuditLog(tx, ctx, {
        action: "payment_method.created",
        entityType: "PaymentMethodConfig",
        entityId: created.id,
        metadata: { name, kind },
      });
      return null;
    });
    if (error) return { ok: false, error };
    revalidateCheckoutPaths();
    return { ok: true, data: undefined };
  } catch {
    return { ok: false, error: "No pudimos agregar la forma de pago" };
  }
}

/** Its kind stays fixed, because past sales are counted under it. */
export async function updatePaymentMethodAction(
  rawInput: UpdatePaymentMethodInput,
): Promise<CatalogActionResult> {
  const parsed = updatePaymentMethodSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? CHECK_FIELDS };
  }
  const auth = await authorizeCatalogAction("manage", DENIED);
  if (!auth.ok) return auth;
  const { ctx } = auth;
  const { id, name, isActive } = parsed.data;
  const locationId = ctx.location.id;

  try {
    const error = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const methods = await tx.paymentMethodConfig.findMany({
        where: { locationId },
        select: { id: true, name: true, isActive: true },
      });
      if (!methods.some((method) => method.id === id)) {
        return "Esa forma de pago ya no existe en esta sucursal";
      }
      const others = methods.filter((method) => method.id !== id);
      if (others.some((method) => method.name.toLowerCase() === name.toLowerCase())) {
        return `Ya tienes una forma de pago llamada "${name}"`;
      }
      if (!isActive && !others.some((method) => method.isActive)) {
        return "Deja al menos una forma de pago activa para poder cobrar";
      }
      await tx.paymentMethodConfig.update({ where: { id }, data: { name, isActive } });
      await writeCatalogAuditLog(tx, ctx, {
        action: "payment_method.updated",
        entityType: "PaymentMethodConfig",
        entityId: id,
        metadata: { name, isActive },
      });
      return null;
    });
    if (error) return { ok: false, error };
    revalidateCheckoutPaths();
    return { ok: true, data: undefined };
  } catch {
    return { ok: false, error: "No pudimos guardar la forma de pago" };
  }
}
