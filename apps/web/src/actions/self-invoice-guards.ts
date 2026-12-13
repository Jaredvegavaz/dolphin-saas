import { createHash, timingSafeEqual } from "node:crypto";
import {
  CfdiStatus,
  OrderPaymentStatus,
  type TenantTxClient,
} from "@dolphin/db";
import { esMxMessages } from "@dolphin/i18n";
import type { OrderForCfdi } from "./self-invoice-helpers";

export interface TokenEligibilityInput {
  tokenExists: boolean;
  inputPin: string;
  storedPin: string | null;
  inputTotalCents: number | null;
  storedTotalCents: number | null;
  expiresAt: Date | null;
  claimedCfdiId: string | null;
  activeGlobalInvoiceId: string | null;
  activeOrderCfdiId: string | null;
  orderState: string | null;
  now?: Date;
}

export type TokenEligibilityResult =
  | { eligible: true }
  | {
      eligible: false;
      reason:
        | "INVALID_CREDENTIALS"
        | "EXPIRED"
        | "ALREADY_CLAIMED"
        | "INCLUDED_IN_GLOBAL"
        | "ORDER_NOT_ELIGIBLE";
      message: string;
    };

function sha256Buffer(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/**
 * Constant-time PIN verification using SHA-256 digests so buffer lengths
 * remain fixed and timing side-channels are avoided.
 */
export function verifyPinTimingSafe(
  inputPin: string,
  storedPin: string,
): boolean {
  const normalizedInput = inputPin.trim();
  const normalizedStored = storedPin.trim();
  if (normalizedInput.length === 0 || normalizedStored.length === 0) {
    return false;
  }
  return timingSafeEqual(
    sha256Buffer(normalizedInput),
    sha256Buffer(normalizedStored),
  );
}

/**
 * Evaluates all anti-brute-force and anti-double-invoicing guards on a SelfInvoiceToken.
 */
export function evaluateSelfInvoiceTokenEligibility(
  input: TokenEligibilityInput,
): TokenEligibilityResult {
  const now = input.now ?? new Date();

  const pinMatches =
    input.tokenExists &&
    input.storedPin !== null &&
    verifyPinTimingSafe(input.inputPin, input.storedPin);
  const totalMatches =
    input.tokenExists &&
    input.inputTotalCents !== null &&
    input.storedTotalCents !== null &&
    input.inputTotalCents === input.storedTotalCents;

  if (!input.tokenExists || !pinMatches || !totalMatches) {
    return {
      eligible: false,
      reason: "INVALID_CREDENTIALS",
      message:
        "No encontramos un ticket que coincida con ese código, PIN y monto total.",
    };
  }

  if (input.claimedCfdiId !== null || input.activeOrderCfdiId !== null) {
    return {
      eligible: false,
      reason: "ALREADY_CLAIMED",
      message: esMxMessages.selfInvoice.lookup.alreadyInvoiced,
    };
  }

  if (input.activeGlobalInvoiceId !== null) {
    return {
      eligible: false,
      reason: "INCLUDED_IN_GLOBAL",
      message:
        "Este ticket ya fue incluido en una Factura Global emitida ante el SAT.",
    };
  }

  if (!input.expiresAt || input.expiresAt.getTime() <= now.getTime()) {
    return {
      eligible: false,
      reason: "EXPIRED",
      message:
        "El plazo para autofacturar este ticket ha vencido. Solicita apoyo en sucursal.",
    };
  }

  if (input.orderState !== "PAID" && input.orderState !== "POSTED") {
    return {
      eligible: false,
      reason: "ORDER_NOT_ELIGIBLE",
      message: "El ticket no se encuentra en estado pagado o fue cancelado.",
    };
  }

  return { eligible: true };
}

export function mapZodFieldErrors(
  issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>,
): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}

export async function loadSelfInvoiceVerificationBundle(
  tx: TenantTxClient,
  params: {
    tokenId: string;
    posOrderId: string;
    organizationId: string;
  },
) {
  const [token, globalInclusion, existingOrderCfdi, fiscalConfig] =
    await Promise.all([
      tx.selfInvoiceToken.findUnique({
        where: { id: params.tokenId },
        select: {
          id: true,
          ticketCode: true,
          pinCode: true,
          totalCents: true,
          expiresAt: true,
          claimedCfdiId: true,
          posOrder: {
            select: {
              id: true,
              orderNumber: true,
              state: true,
              paidAt: true,
              createdAt: true,
              subtotalExclCents: true,
              taxCents: true,
              tipCents: true,
              roundingDiffCents: true,
              totalCents: true,
              organization: { select: { name: true } },
              location: { select: { name: true } },
              lines: {
                orderBy: { createdAt: "asc" },
                select: {
                  productNameSnapshot: true,
                  qty: true,
                  unitPriceCents: true,
                  subtotalExclCents: true,
                  taxCents: true,
                  subtotalInclCents: true,
                  kdsItemStatus: true,
                  taxSnapshotJson: true,
                  menuItem: {
                    select: {
                      satClaveProdServ: true,
                      satClaveUnidad: true,
                    },
                  },
                },
              },
              payments: {
                select: {
                  amountCents: true,
                  isChange: true,
                  status: true,
                  paymentMethod: {
                    select: { satFormaPagoCode: true },
                  },
                },
              },
            },
          },
        },
      }),
      tx.cfdiGlobalIncludedOrder.findFirst({
        where: {
          posOrderId: params.posOrderId,
          cfdiDocument: { status: { not: CfdiStatus.CANCELLED } },
        },
        select: { cfdiDocumentId: true },
      }),
      tx.cfdiDocument.findFirst({
        where: {
          posOrderId: params.posOrderId,
          status: { not: CfdiStatus.CANCELLED },
        },
        select: { id: true },
      }),
      tx.fiscalConfig.findUnique({
        where: { organizationId: params.organizationId },
        select: {
          id: true,
          rfc: true,
          legalName: true,
          regimenFiscal: true,
          expeditionZip: true,
          defaultSerie: true,
          nextFolio: true,
        },
      }),
    ]);

  return { token, globalInclusion, existingOrderCfdi, fiscalConfig };
}

export function toOrderForCfdi(
  token: NonNullable<
    Awaited<ReturnType<typeof loadSelfInvoiceVerificationBundle>>["token"]
  >,
): OrderForCfdi {
  const order = token.posOrder;
  const primaryPayment = order.payments
    .filter((p) => p.status === OrderPaymentStatus.DONE && !p.isChange)
    .sort((a, b) => b.amountCents - a.amountCents)[0];

  const rawForma = primaryPayment?.paymentMethod.satFormaPagoCode ?? "01";
  const formaPagoCode = rawForma === "99" ? "01" : rawForma;

  return {
    ticketCode: token.ticketCode,
    orderNumber: order.orderNumber,
    organizationName: order.organization.name,
    branchName: order.location.name,
    paidAt: order.paidAt,
    createdAt: order.createdAt,
    expiresAt: token.expiresAt,
    subtotalExclCents: order.subtotalExclCents,
    taxCents: order.taxCents,
    tipCents: order.tipCents,
    roundingDiffCents: order.roundingDiffCents,
    totalCents: order.totalCents,
    formaPagoCode,
    lines: order.lines.map((line) => ({
      productNameSnapshot: line.productNameSnapshot,
      qty: Number(line.qty),
      unitPriceCents: line.unitPriceCents,
      subtotalExclCents: line.subtotalExclCents,
      taxCents: line.taxCents,
      subtotalInclCents: line.subtotalInclCents,
      kdsItemStatus: line.kdsItemStatus,
      taxSnapshotJson: line.taxSnapshotJson,
      satClaveProdServ: line.menuItem.satClaveProdServ,
      satClaveUnidad: line.menuItem.satClaveUnidad,
    })),
  };
}
