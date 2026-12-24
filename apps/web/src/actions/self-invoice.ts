"use server";

import {
  CfdiMetodoPago,
  CfdiStatus,
  CfdiType,
  prisma,
  withTenantTransaction,
} from "@dolphin/db";
import {
  createSandboxPacAdapter,
  validateCfdi40Payload,
} from "@dolphin/domain";
import type {
  SelfInvoiceActionResult,
  SelfInvoiceOrderPreviewDto,
  SelfInvoiceStampedDto,
} from "@/components/self-invoice/types";
import { CFDI_UNAVAILABLE_ERROR, isCfdiAvailable } from "@/lib/cfdi-availability";
import {
  claimSelfInvoiceSchema,
  lookupSelfInvoiceSchema,
  parseTotalPesosToCents,
  type ClaimSelfInvoiceInput,
  type LookupSelfInvoiceInput,
} from "@/schemas/self-invoice";
import {
  evaluateSelfInvoiceTokenEligibility,
  loadSelfInvoiceVerificationBundle,
  mapZodFieldErrors,
  toOrderForCfdi,
} from "./self-invoice-guards";
import {
  buildSelfInvoiceCfdiPayload,
  serializeSafeOrderPreview,
} from "./self-invoice-helpers";

export async function lookupSelfInvoiceTicketAction(
  rawInput: LookupSelfInvoiceInput,
): Promise<SelfInvoiceActionResult<SelfInvoiceOrderPreviewDto>> {
  if (!isCfdiAvailable()) {
    return { ok: false, error: CFDI_UNAVAILABLE_ERROR };
  }

  const parsed = lookupSelfInvoiceSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Datos del ticket inválidos",
      fieldErrors: mapZodFieldErrors(parsed.error.issues),
    };
  }

  const inputTotalCents = parseTotalPesosToCents(parsed.data.totalPesos);
  const tokenStub = await prisma.selfInvoiceToken.findUnique({
    where: { ticketCode: parsed.data.ticketCode },
    select: {
      id: true,
      organizationId: true,
      locationId: true,
      posOrderId: true,
    },
  });

  if (!tokenStub) {
    const failed = evaluateSelfInvoiceTokenEligibility({
      tokenExists: false,
      inputPin: parsed.data.pinCode,
      storedPin: null,
      inputTotalCents,
      storedTotalCents: null,
      expiresAt: null,
      claimedCfdiId: null,
      activeGlobalInvoiceId: null,
      activeOrderCfdiId: null,
      orderState: null,
    });
    return { ok: false, error: failed.eligible ? "" : failed.message };
  }

  return withTenantTransaction(
    {
      organizationId: tokenStub.organizationId,
      locationId: tokenStub.locationId,
    },
    async (tx) => {
      const { token, globalInclusion, existingOrderCfdi, fiscalConfig } =
        await loadSelfInvoiceVerificationBundle(tx, {
          tokenId: tokenStub.id,
          posOrderId: tokenStub.posOrderId,
          organizationId: tokenStub.organizationId,
        });

      const eligibility = evaluateSelfInvoiceTokenEligibility({
        tokenExists: token !== null,
        inputPin: parsed.data.pinCode,
        storedPin: token?.pinCode ?? null,
        inputTotalCents,
        storedTotalCents: token?.totalCents ?? null,
        expiresAt: token?.expiresAt ?? null,
        claimedCfdiId: token?.claimedCfdiId ?? null,
        activeGlobalInvoiceId: globalInclusion?.cfdiDocumentId ?? null,
        activeOrderCfdiId: existingOrderCfdi?.id ?? null,
        orderState: token?.posOrder.state ?? null,
      });

      if (!eligibility.eligible || !token) {
        return {
          ok: false,
          error: eligibility.eligible
            ? "Ticket no disponible"
            : eligibility.message,
        };
      }

      if (!fiscalConfig) {
        return {
          ok: false,
          error:
            "Este establecimiento aún no concluye su configuración fiscal para autofacturación.",
        };
      }

      return {
        ok: true,
        data: serializeSafeOrderPreview(toOrderForCfdi(token)),
      };
    },
  );
}

export async function claimSelfInvoiceAction(
  rawInput: ClaimSelfInvoiceInput,
): Promise<SelfInvoiceActionResult<SelfInvoiceStampedDto>> {
  if (!isCfdiAvailable()) {
    return { ok: false, error: CFDI_UNAVAILABLE_ERROR };
  }

  const parsed = claimSelfInvoiceSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ?? "Revisa los datos fiscales capturados",
      fieldErrors: mapZodFieldErrors(parsed.error.issues),
    };
  }

  const inputTotalCents = parseTotalPesosToCents(parsed.data.totalPesos);
  const tokenStub = await prisma.selfInvoiceToken.findUnique({
    where: { ticketCode: parsed.data.ticketCode },
    select: {
      id: true,
      organizationId: true,
      locationId: true,
      posOrderId: true,
    },
  });

  if (!tokenStub) {
    return {
      ok: false,
      error:
        "No encontramos un ticket que coincida con ese código, PIN y monto total.",
    };
  }

  try {
    return await withTenantTransaction(
      {
        organizationId: tokenStub.organizationId,
        locationId: tokenStub.locationId,
      },
      async (tx) => {
        const { token, globalInclusion, existingOrderCfdi, fiscalConfig } =
          await loadSelfInvoiceVerificationBundle(tx, {
            tokenId: tokenStub.id,
            posOrderId: tokenStub.posOrderId,
            organizationId: tokenStub.organizationId,
          });

        const eligibility = evaluateSelfInvoiceTokenEligibility({
          tokenExists: token !== null,
          inputPin: parsed.data.pinCode,
          storedPin: token?.pinCode ?? null,
          inputTotalCents,
          storedTotalCents: token?.totalCents ?? null,
          expiresAt: token?.expiresAt ?? null,
          claimedCfdiId: token?.claimedCfdiId ?? null,
          activeGlobalInvoiceId: globalInclusion?.cfdiDocumentId ?? null,
          activeOrderCfdiId: existingOrderCfdi?.id ?? null,
          orderState: token?.posOrder.state ?? null,
        });

        if (!eligibility.eligible || !token) {
          return {
            ok: false,
            error: eligibility.eligible
              ? "Ticket no elegible para facturación"
              : eligibility.message,
          };
        }

        if (!fiscalConfig) {
          return {
            ok: false,
            error:
              "Este establecimiento aún no concluye su configuración fiscal.",
          };
        }

        const updatedConfig = await tx.fiscalConfig.update({
          where: { id: fiscalConfig.id },
          data: { nextFolio: { increment: 1 } },
          select: { defaultSerie: true, nextFolio: true },
        });
        const assignedFolio = String(Math.max(1, updatedConfig.nextFolio - 1));
        const assignedSerie = updatedConfig.defaultSerie || "A";

        const orderForCfdi = toOrderForCfdi(token);
        const now = new Date();
        const cfdiPayload = buildSelfInvoiceCfdiPayload({
          emitter: {
            rfc: fiscalConfig.rfc,
            legalName: fiscalConfig.legalName,
            regimenFiscal: fiscalConfig.regimenFiscal,
            expeditionZip: fiscalConfig.expeditionZip,
            serie: assignedSerie,
            folio: assignedFolio,
          },
          order: orderForCfdi,
          receiver: {
            rfc: parsed.data.rfc,
            legalName: parsed.data.legalName,
            fiscalZip: parsed.data.fiscalZip,
            regimenFiscal: parsed.data.regimenFiscal,
            usoCfdi: parsed.data.usoCfdi,
            emailForCfdi: parsed.data.emailForCfdi,
          },
          fechaIso: now.toISOString().slice(0, 19),
        });

        const annex20Check = validateCfdi40Payload(cfdiPayload);
        if (!annex20Check.isValid) {
          return {
            ok: false,
            error:
              annex20Check.errors[0]?.message ??
              "Los datos fiscales no cumplen con el Anexo 20 CFDI 4.0",
          };
        }

        const pac = createSandboxPacAdapter({
          fixedTimestamp: now.toISOString(),
        });
        const stampResult = await pac.stamp({
          cfdiPayload,
          idempotencyKey: `self-invoice:${token.id}:${assignedSerie}-${assignedFolio}`,
        });

        const existingProfile = await tx.customerFiscalProfile.findFirst({
          where: {
            organizationId: tokenStub.organizationId,
            rfc: cfdiPayload.receptor.rfc,
          },
          select: { id: true },
        });

        const profileData = {
          legalName: cfdiPayload.receptor.nombre,
          regimenFiscal: cfdiPayload.receptor.regimenFiscalReceptor,
          fiscalZip: cfdiPayload.receptor.domicilioFiscalReceptor,
          defaultUsoCfdi: cfdiPayload.receptor.usoCfdi,
          emailForCfdi: parsed.data.emailForCfdi,
        };

        if (existingProfile) {
          await tx.customerFiscalProfile.update({
            where: { id: existingProfile.id },
            data: profileData,
          });
        } else {
          await tx.customerFiscalProfile.create({
            data: {
              organizationId: tokenStub.organizationId,
              rfc: cfdiPayload.receptor.rfc,
              ...profileData,
            },
          });
        }

        const cfdiDocument = await tx.cfdiDocument.create({
          data: {
            organizationId: tokenStub.organizationId,
            locationId: tokenStub.locationId,
            posOrderId: token.posOrder.id,
            isGlobalInvoice: false,
            cfdiType: CfdiType.I,
            serie: assignedSerie,
            folio: assignedFolio,
            issuerRfc: cfdiPayload.emisor.rfc,
            receiverRfc: cfdiPayload.receptor.rfc,
            receiverName: cfdiPayload.receptor.nombre,
            receiverZip: cfdiPayload.receptor.domicilioFiscalReceptor,
            receiverRegimen: cfdiPayload.receptor.regimenFiscalReceptor,
            usoCfdi: cfdiPayload.receptor.usoCfdi,
            formaPago: cfdiPayload.formaPago,
            metodoPago: CfdiMetodoPago.PUE,
            subtotalCents: cfdiPayload.subtotalCents ?? 0,
            discountCents: cfdiPayload.descuentoCents ?? 0,
            totalTaxesCents: cfdiPayload.totalImpuestosTrasladadosCents ?? 0,
            totalCents: cfdiPayload.totalCents ?? orderForCfdi.totalCents,
            pacProvider: stampResult.provider,
            pacInvoiceId: stampResult.pacId,
            satUuid: stampResult.uuid,
            status: CfdiStatus.STAMPED,
            xmlPayload: stampResult.xmlContent,
            stampedAt: new Date(stampResult.stampedAt),
          },
          select: {
            id: true,
            satUuid: true,
            serie: true,
            folio: true,
            stampedAt: true,
          },
        });

        const claimUpdate = await tx.selfInvoiceToken.updateMany({
          where: { id: token.id, claimedCfdiId: null },
          data: { claimedCfdiId: cfdiDocument.id },
        });
        if (claimUpdate.count !== 1) {
          throw new Error("SELF_INVOICE_ALREADY_CLAIMED");
        }

        const preview = serializeSafeOrderPreview(orderForCfdi);
        return {
          ok: true,
          data: {
            satUuid: cfdiDocument.satUuid ?? stampResult.uuid,
            serie: cfdiDocument.serie,
            folio: cfdiDocument.folio,
            stampedAtIso: (
              cfdiDocument.stampedAt ?? new Date(stampResult.stampedAt)
            ).toISOString(),
            ticketCode: token.ticketCode,
            orderNumber: token.posOrder.orderNumber,
            branchName: token.posOrder.location.name,
            issuerRfc: cfdiPayload.emisor.rfc,
            issuerName: cfdiPayload.emisor.nombre,
            issuerRegimen: cfdiPayload.emisor.regimenFiscal,
            expeditionZip: cfdiPayload.lugarExpedicion,
            receiverRfc: cfdiPayload.receptor.rfc,
            receiverName: cfdiPayload.receptor.nombre,
            receiverZip: cfdiPayload.receptor.domicilioFiscalReceptor,
            receiverRegimen: cfdiPayload.receptor.regimenFiscalReceptor,
            usoCfdi: cfdiPayload.receptor.usoCfdi,
            formaPago: cfdiPayload.formaPago,
            metodoPago: cfdiPayload.metodoPago,
            subtotalCents: cfdiPayload.subtotalCents ?? 0,
            totalTaxesCents: cfdiPayload.totalImpuestosTrasladadosCents ?? 0,
            totalCents: cfdiPayload.totalCents ?? orderForCfdi.totalCents,
            emailForCfdi: parsed.data.emailForCfdi,
            xmlPayload: stampResult.xmlContent,
            items: preview.items,
          },
        };
      },
    );
  } catch (err) {
    if (err instanceof Error && err.message === "SELF_INVOICE_ALREADY_CLAIMED") {
      return {
        ok: false,
        error: "Este ticket ya fue facturado anteriormente.",
      };
    }
    return {
      ok: false,
      error: "No fue posible timbrar tu factura en este momento. Intenta de nuevo.",
    };
  }
}
