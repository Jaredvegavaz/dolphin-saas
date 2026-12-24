"use server";

import { createId, withTenantTransaction } from "@dolphin/db";
import type {
  CustomerRowDto,
  LoyaltyLedgerEntryDto,
} from "@/components/crm/types";
import { requireTenantContext } from "@/lib/session";
import {
  adjustCustomerPointsSchema,
  customerUpsertSchema,
  type AdjustCustomerPointsInput,
  type CustomerUpsertInput,
} from "@/schemas/crm";
import {
  canAdjustPointsContext,
  canEditCustomersContext,
  revalidateCrmPaths,
  serializeCustomerRow,
  writeCrmAuditLog,
  type CrmActionResult,
} from "./crm-shared";

export async function upsertCustomerAction(
  rawInput: CustomerUpsertInput,
): Promise<CrmActionResult<CustomerRowDto>> {
  const parsed = customerUpsertSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Datos de cliente inválidos",
    };
  }

  const ctx = await requireTenantContext();
  if (!canEditCustomersContext(ctx)) {
    return {
      ok: false,
      error: "No tienes permisos para registrar o editar clientes",
    };
  }

  const data = parsed.data;
  const birthdayDate = data.birthday
    ? new Date(`${data.birthday}T00:00:00.000Z`)
    : null;

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      if (data.phoneE164) {
        const duplicatePhone = await tx.customer.findFirst({
          where: {
            phoneE164: data.phoneE164,
            ...(data.id ? { id: { not: data.id } } : {}),
          },
          select: { id: true, fullName: true },
        });
        if (duplicatePhone) {
          return {
            error: `Ya existe un cliente registrado con ese teléfono (${duplicatePhone.fullName})` as const,
          };
        }
      }

      if (data.id) {
        const existing = await tx.customer.findFirst({
          where: { id: data.id },
          select: { id: true, loyaltyCardCode: true },
        });
        if (!existing) {
          return { error: "Cliente no encontrado" as const };
        }

        const updated = await tx.customer.update({
          where: { id: existing.id },
          data: {
            fullName: data.fullName,
            phoneE164: data.phoneE164 ?? null,
            email: data.email ?? null,
            birthday: birthdayDate,
            preferredLocationId: data.preferredLocationId ?? null,
            loyaltyCardCode: data.loyaltyCardCode ?? existing.loyaltyCardCode,
            tags: data.tags,
            marketingOptIn: data.marketingOptIn,
            notes: data.notes ?? null,
          },
          include: {
            preferredLocation: { select: { name: true } },
          },
        });

        await writeCrmAuditLog(tx, ctx, {
          action: "customer.updated",
          entityType: "Customer",
          entityId: updated.id,
          metadata: { fullName: updated.fullName },
        });

        return { customer: serializeCustomerRow(updated) };
      }

      const cardCode =
        data.loyaltyCardCode ?? `DL-${createId().slice(0, 6).toUpperCase()}`;

      const created = await tx.customer.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          preferredLocationId: data.preferredLocationId ?? ctx.location.id,
          fullName: data.fullName,
          phoneE164: data.phoneE164 ?? null,
          email: data.email ?? null,
          birthday: birthdayDate,
          loyaltyCardCode: cardCode,
          tags: data.tags,
          marketingOptIn: data.marketingOptIn,
          notes: data.notes ?? null,
        },
        include: {
          preferredLocation: { select: { name: true } },
        },
      });

      await writeCrmAuditLog(tx, ctx, {
        action: "customer.created",
        entityType: "Customer",
        entityId: created.id,
        metadata: {
          fullName: created.fullName,
          loyaltyCardCode: created.loyaltyCardCode,
        },
      });

      return { customer: serializeCustomerRow(created) };
    });

    if ("error" in res && res.error) {
      return { ok: false, error: res.error };
    }

    revalidateCrmPaths();
    return { ok: true, data: res.customer };
  } catch {
    return { ok: false, error: "No pudimos guardar el cliente" };
  }
}

export async function adjustCustomerPointsAction(
  rawInput: AdjustCustomerPointsInput,
): Promise<
  CrmActionResult<{
    customerId: string;
    pointsBalance: number;
    entry: LoyaltyLedgerEntryDto;
  }>
> {
  const parsed = adjustCustomerPointsSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Ajuste de puntos inválido",
    };
  }

  const ctx = await requireTenantContext();
  if (!canAdjustPointsContext(ctx)) {
    return {
      ok: false,
      error: "No tienes permisos para ajustar puntos de lealtad",
    };
  }

  const { customerId, direction, points, reason } = parsed.data;
  const deltaPoints = direction === "ADD" ? points : -points;

  try {
    const res = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const customer = await tx.customer.findFirst({
        where: { id: customerId },
        select: { id: true, fullName: true, pointsBalance: true },
      });
      if (!customer) {
        return { error: "Cliente no encontrado" as const };
      }

      if (customer.pointsBalance + deltaPoints < 0) {
        return {
          error: `Saldo insuficiente: el cliente tiene ${customer.pointsBalance} pts disponibles` as const,
        };
      }

      let program = await tx.loyaltyProgram.findFirst({
        orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
      });

      if (!program) {
        program = await tx.loyaltyProgram.create({
          data: {
            id: createId(),
            organizationId: ctx.organization.id,
            name: "Programa de lealtad",
            earnCentsPerPoint: 1000,
            redeemCentsPerPoint: 100,
            minRedeemPoints: 50,
            pointsExpiryDays: 365,
            isActive: true,
          },
        });
      }

      const expiresAt =
        deltaPoints > 0 && program.pointsExpiryDays
          ? new Date(Date.now() + program.pointsExpiryDays * 86_400_000)
          : null;

      const [updatedCustomer, createdEntry] = await Promise.all([
        tx.customer.update({
          where: { id: customer.id },
          data: {
            pointsBalance: { increment: deltaPoints },
          },
          select: { id: true, pointsBalance: true },
        }),
        tx.loyaltyLedgerEntry.create({
          data: {
            id: createId(),
            organizationId: ctx.organization.id,
            locationId: ctx.location.id,
            customerId: customer.id,
            programId: program.id,
            deltaPoints,
            reason,
            expiresAt,
          },
          include: {
            location: { select: { name: true } },
            program: { select: { name: true } },
          },
        }),
      ]);

      await writeCrmAuditLog(tx, ctx, {
        action: "customer.points_adjusted",
        entityType: "Customer",
        entityId: customer.id,
        metadata: {
          deltaPoints,
          reason,
          newPointsBalance: updatedCustomer.pointsBalance,
        },
      });

      const entryDto: LoyaltyLedgerEntryDto = {
        id: createdEntry.id,
        locationId: createdEntry.locationId,
        locationName: createdEntry.location.name,
        programId: createdEntry.programId,
        programName: createdEntry.program.name,
        posOrderId: null,
        orderNumber: null,
        deltaPoints: createdEntry.deltaPoints,
        reason: createdEntry.reason,
        expiresAtIso: createdEntry.expiresAt
          ? createdEntry.expiresAt.toISOString()
          : null,
        createdAtIso: createdEntry.createdAt.toISOString(),
      };

      return {
        customerId: updatedCustomer.id,
        pointsBalance: updatedCustomer.pointsBalance,
        entry: entryDto,
      };
    });

    if ("error" in res && res.error) {
      return { ok: false, error: res.error };
    }

    revalidateCrmPaths();
    return { ok: true, data: res };
  } catch {
    return { ok: false, error: "No pudimos actualizar el saldo de puntos" };
  }
}
