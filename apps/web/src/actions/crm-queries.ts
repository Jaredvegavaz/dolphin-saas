"use server";

import { getTenantDb, withTenantTransaction } from "@dolphin/db";
import type {
  CrmWorkspaceData,
  CustomerDetailDto,
  CustomerVisitDto,
  LoyaltyLedgerEntryDto,
} from "@/components/crm/types";
import { canSeeBackOffice } from "@/lib/back-office-access";
import { requireTenantContext } from "@/lib/session";
import {
  canAdjustPointsContext,
  canEditCustomersContext,
  canManageLoyaltyContext,
  serializeCustomerRow,
  serializeLoyaltyCoupon,
  serializeLoyaltyProgram,
  type CrmActionResult,
} from "./crm-shared";

export async function loadCrmWorkspaceData(): Promise<CrmWorkspaceData> {
  // Exposed as a server action by the file's "use server": never trust a
  // caller-supplied context. Re-derive it from the signed session so one
  // restaurant cannot read another's data by forging the argument.
  const ctx = await requireTenantContext();
  if (!canSeeBackOffice(ctx)) throw new Error("FORBIDDEN: back office role required");
  const db = getTenantDb(ctx.tenantCtx);

  const [customers, program, coupons] = await Promise.all([
    db.customer.findMany({
      include: {
        preferredLocation: { select: { name: true } },
      },
      orderBy: [
        { lastVisitAt: { sort: "desc", nulls: "last" } },
        { totalSpendCents: "desc" },
        { createdAt: "desc" },
      ],
      take: 500,
    }),
    db.loyaltyProgram.findFirst({
      orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
    }),
    db.loyaltyCoupon.findMany({
      orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
      take: 200,
    }),
  ]);

  return {
    activeLocation: {
      id: ctx.location.id,
      name: ctx.location.name,
      timezone: ctx.location.timezone,
    },
    locations: ctx.locations.map((loc) => ({
      id: loc.id,
      name: loc.name,
      timezone: loc.timezone,
    })),
    permissions: {
      canEditCustomers: canEditCustomersContext(ctx),
      canAdjustPoints: canAdjustPointsContext(ctx),
      canManageLoyalty: canManageLoyaltyContext(ctx),
    },
    customers: customers.map(serializeCustomerRow),
    loyaltyProgram: program ? serializeLoyaltyProgram(program) : null,
    coupons: coupons.map(serializeLoyaltyCoupon),
    serverNowIso: new Date().toISOString(),
  };
}

export async function getCustomerDetailAction(
  customerId: string,
): Promise<CrmActionResult<CustomerDetailDto>> {
  const trimmedId = customerId.trim();
  if (!trimmedId) {
    return { ok: false, error: "Identificador de cliente inválido" };
  }

  const ctx = await requireTenantContext();
  if (!canSeeBackOffice(ctx)) {
    return { ok: false, error: "No tienes permiso para ver a los clientes" };
  }

  try {
    const detail = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const customer = await tx.customer.findFirst({
        where: { id: trimmedId },
        include: {
          preferredLocation: { select: { name: true } },
        },
      });
      if (!customer) return null;

      const [visits, ledger] = await Promise.all([
        tx.customerVisit.findMany({
          where: { customerId: customer.id },
          include: {
            location: { select: { name: true } },
            posOrder: { select: { orderNumber: true, dailyFolio: true } },
          },
          orderBy: { visitedAt: "desc" },
          take: 50,
        }),
        tx.loyaltyLedgerEntry.findMany({
          where: { customerId: customer.id },
          include: {
            location: { select: { name: true } },
            program: { select: { name: true } },
            posOrder: { select: { orderNumber: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 50,
        }),
      ]);

      const serializedVisits: CustomerVisitDto[] = visits.map((v) => ({
        id: v.id,
        locationId: v.locationId,
        locationName: v.location.name,
        source: v.source,
        posOrderId: v.posOrderId,
        orderNumber: v.posOrder?.orderNumber ?? null,
        dailyFolio: v.posOrder?.dailyFolio ?? null,
        spentCents: v.spentCents,
        pointsEarned: v.pointsEarned,
        pointsRedeemed: v.pointsRedeemed,
        visitedAtIso: v.visitedAt.toISOString(),
      }));

      const serializedLedger: LoyaltyLedgerEntryDto[] = ledger.map((entry) => ({
        id: entry.id,
        locationId: entry.locationId,
        locationName: entry.location.name,
        programId: entry.programId,
        programName: entry.program.name,
        posOrderId: entry.posOrderId,
        orderNumber: entry.posOrder?.orderNumber ?? null,
        deltaPoints: entry.deltaPoints,
        reason: entry.reason,
        expiresAtIso: entry.expiresAt ? entry.expiresAt.toISOString() : null,
        createdAtIso: entry.createdAt.toISOString(),
      }));

      return {
        customer: serializeCustomerRow(customer),
        visits: serializedVisits,
        ledgerEntries: serializedLedger,
      };
    });

    if (!detail) {
      return { ok: false, error: "Cliente no encontrado" };
    }

    return { ok: true, data: detail };
  } catch {
    return { ok: false, error: "No pudimos cargar el perfil del cliente" };
  }
}
