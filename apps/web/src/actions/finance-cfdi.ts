"use server";

import {
  CfdiMetodoPago,
  CfdiStatus,
  CfdiType,
  OrderPaymentStatus,
  PosOrderState,
  createId,
  withTenantTransaction,
} from "@dolphin/db";
import {
  CfdiValidationError,
  GENERIC_PUBLIC_RFC,
  createSandboxPacAdapter,
  validateCfdi40Payload,
} from "@dolphin/domain";
import type { CfdiDocumentDto } from "@/components/finance/types";
import { CFDI_UNAVAILABLE_ERROR, isCfdiAvailable } from "@/lib/cfdi-availability";
import { requireTenantContext } from "@/lib/session";
import {
  cancelCfdiSchema,
  stampGlobalCfdiSchema,
  type CancelCfdiInput,
  type StampGlobalCfdiInput,
} from "@/schemas/finance";
import { buildGlobalCfdiPayload } from "./finance-cfdi-helpers";
import {
  canManageFinanceContext,
  revalidateFinancePaths,
  serializeCfdiDocument,
  writeFinanceAuditLog,
  type FinanceActionResult,
} from "./finance-shared";

export async function stampGlobalCfdiAction(
  rawInput: StampGlobalCfdiInput,
): Promise<FinanceActionResult<CfdiDocumentDto>> {
  if (!isCfdiAvailable()) {
    return { ok: false, error: CFDI_UNAVAILABLE_ERROR };
  }

  const parsed = stampGlobalCfdiSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ?? "Parámetros de Factura Global inválidos",
    };
  }

  const ctx = await requireTenantContext();
  if (!canManageFinanceContext(ctx)) {
    return {
      ok: false,
      error: "No cuentas con permiso para timbrar comprobantes CFDI",
    };
  }

  const data = parsed.data;

  try {
    const result = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const fiscalConfig = await tx.fiscalConfig.findFirst();
      if (!fiscalConfig) {
        return {
          ok: false as const,
          error:
            "Configura primero los datos fiscales del emisor (RFC, Razón Social, Régimen y C.P.) antes de timbrar.",
        };
      }

      const eligibleOrders = await tx.posOrder.findMany({
        where: {
          locationId: ctx.location.id,
          state: { in: [PosOrderState.PAID, PosOrderState.POSTED] },
          isRefund: false,
          totalCents: { gt: 0 },
          ...(data.orderIds && data.orderIds.length > 0
            ? { id: { in: data.orderIds } }
            : {}),
          cfdiGlobalIncludedOrder: { is: null },
          cfdiDocuments: {
            none: {
              status: {
                in: [CfdiStatus.STAMPED, CfdiStatus.STAMPING, CfdiStatus.CANCELLING],
              },
            },
          },
          OR: [
            { selfInvoiceToken: { is: null } },
            { selfInvoiceToken: { is: { claimedCfdiId: null } } },
            {
              selfInvoiceToken: {
                is: { claimedCfdi: { status: CfdiStatus.CANCELLED } },
              },
            },
          ],
        },
        include: {
          payments: {
            where: { status: OrderPaymentStatus.DONE, isChange: false },
            select: {
              amountCents: true,
              paymentMethod: { select: { satFormaPagoCode: true } },
            },
          },
        },
        orderBy: [{ paidAt: "asc" }, { createdAt: "asc" }],
      });

      if (eligibleOrders.length === 0) {
        return {
          ok: false as const,
          error: "No hay tickets pagados pendientes de facturar en esta sucursal",
        };
      }

      const updatedConfig = await tx.fiscalConfig.update({
        where: { id: fiscalConfig.id },
        data: { nextFolio: { increment: 1 } },
        select: { nextFolio: true },
      });
      const folioNumber = String(updatedConfig.nextFolio - 1);
      const serie = fiscalConfig.defaultSerie.trim() || "A";

      const built = buildGlobalCfdiPayload({
        fiscalConfig,
        serie,
        folioNumber,
        taxZone: ctx.location.taxZone,
        globalInfo: data,
        orders: eligibleOrders,
      });

      const validation = validateCfdi40Payload(built.payload);
      if (!validation.isValid) {
        return {
          ok: false as const,
          error: `Validación Anexo 20 fallida: ${validation.errors.map((e) => e.message).join("; ")}`,
        };
      }

      const pac = createSandboxPacAdapter({
        fixedTimestamp: new Date().toISOString(),
      });
      const stampRes = await pac.stamp({
        cfdiPayload: built.payload,
        idempotencyKey: `${ctx.organization.id}:${serie}-${folioNumber}:${eligibleOrders.map((o) => o.id).join(",")}`,
      });

      const cfdiDoc = await tx.cfdiDocument.create({
        data: {
          id: createId(),
          organizationId: ctx.organization.id,
          locationId: ctx.location.id,
          isGlobalInvoice: true,
          globalPeriodicity: data.periodicidad,
          globalMonth: data.meses,
          globalYear: data.anio,
          cfdiType: CfdiType.I,
          serie,
          folio: folioNumber,
          issuerRfc: fiscalConfig.rfc,
          receiverRfc: GENERIC_PUBLIC_RFC,
          receiverName: "PUBLICO EN GENERAL",
          receiverZip: fiscalConfig.expeditionZip,
          receiverRegimen: "616",
          usoCfdi: "S01",
          formaPago: built.formaPago,
          metodoPago: CfdiMetodoPago.PUE,
          subtotalCents: built.subtotalCents,
          discountCents: 0,
          totalTaxesCents: built.totalTaxesCents,
          totalCents: built.totalCents,
          pacProvider: fiscalConfig.pacProvider,
          pacInvoiceId: stampRes.pacId,
          satUuid: stampRes.uuid,
          status: CfdiStatus.STAMPED,
          xmlPayload: stampRes.xmlContent,
          stampedAt: new Date(stampRes.stampedAt),
        },
      });

      await tx.cfdiGlobalIncludedOrder.createMany({
        data: eligibleOrders.map((order) => ({
          id: createId(),
          organizationId: ctx.organization.id,
          cfdiDocumentId: cfdiDoc.id,
          posOrderId: order.id,
          amountCents: order.subtotalExclCents + order.taxCents,
        })),
      });

      await writeFinanceAuditLog(tx, ctx, {
        action: "finance.cfdi_global_stamped",
        entityType: "CfdiDocument",
        entityId: cfdiDoc.id,
        metadata: {
          satUuid: stampRes.uuid,
          serie,
          folio: folioNumber,
          ordersCount: eligibleOrders.length,
          totalCents: built.totalCents,
        },
      });

      return {
        ok: true as const,
        doc: serializeCfdiDocument({
          ...cfdiDoc,
          _count: { includedOrders: eligibleOrders.length },
        }),
      };
    });

    if (!result.ok) {
      return { ok: false, error: result.error };
    }

    revalidateFinancePaths();
    return { ok: true, data: result.doc };
  } catch (err) {
    if (err instanceof CfdiValidationError) {
      return { ok: false, error: err.message };
    }
    return { ok: false, error: "No pudimos timbrar la Factura Global ante el SAT" };
  }
}

export async function cancelCfdiAction(
  rawInput: CancelCfdiInput,
): Promise<FinanceActionResult<CfdiDocumentDto>> {
  if (!isCfdiAvailable()) {
    return { ok: false, error: CFDI_UNAVAILABLE_ERROR };
  }

  const parsed = cancelCfdiSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Revisa los datos de cancelación",
    };
  }

  const ctx = await requireTenantContext();
  if (!canManageFinanceContext(ctx)) {
    return {
      ok: false,
      error: "No cuentas con permiso para cancelar comprobantes CFDI",
    };
  }

  const { cfdiId, motive, replacementUuid } = parsed.data;

  try {
    const result = await withTenantTransaction(ctx.tenantCtx, async (tx) => {
      const existing = await tx.cfdiDocument.findFirst({
        where: { id: cfdiId, locationId: ctx.location.id },
      });

      if (!existing) {
        return { ok: false as const, error: "Comprobante CFDI no encontrado" };
      }
      if (existing.status !== CfdiStatus.STAMPED) {
        return {
          ok: false as const,
          error: "Solo puedes cancelar comprobantes timbrados",
        };
      }
      if (!existing.satUuid) {
        return {
          ok: false as const,
          error: "El comprobante no tiene UUID fiscal timbrado",
        };
      }

      const pac = createSandboxPacAdapter({
        fixedTimestamp: new Date().toISOString(),
      });
      await pac.cancel({
        uuid: existing.satUuid,
        emisorRfc: existing.issuerRfc,
        motivo: motive,
        ...(replacementUuid ? { folioSustitucion: replacementUuid } : {}),
      });

      const updated = await tx.cfdiDocument.update({
        where: { id: existing.id },
        data: {
          status: CfdiStatus.CANCELLED,
          cancellationReason:
            motive === "01" && replacementUuid
              ? `${motive}:${replacementUuid}`
              : motive,
          lastPacError: null,
        },
      });

      if (existing.isGlobalInvoice) {
        await tx.cfdiGlobalIncludedOrder.deleteMany({
          where: { cfdiDocumentId: existing.id },
        });
      }

      await tx.selfInvoiceToken.updateMany({
        where: { claimedCfdiId: existing.id },
        data: { claimedCfdiId: null },
      });

      await writeFinanceAuditLog(tx, ctx, {
        action: "finance.cfdi_cancelled",
        entityType: "CfdiDocument",
        entityId: existing.id,
        metadata: {
          satUuid: existing.satUuid,
          motive,
          replacementUuid,
          releasedGlobalOrders: existing.isGlobalInvoice,
        },
      });

      return {
        ok: true as const,
        doc: serializeCfdiDocument({
          ...updated,
          _count: { includedOrders: 0 },
        }),
      };
    });

    if (!result.ok) {
      return { ok: false, error: result.error };
    }

    revalidateFinancePaths();
    return { ok: true, data: result.doc };
  } catch (err) {
    if (err instanceof CfdiValidationError) {
      return { ok: false, error: err.message };
    }
    return { ok: false, error: "No pudimos cancelar el CFDI ante el SAT" };
  }
}
