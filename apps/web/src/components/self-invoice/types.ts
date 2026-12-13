export type SelfInvoiceActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export type SelfInvoiceStep = "lookup" | "fiscal" | "stamped";

export interface SelfInvoicePreviewItemDto {
  description: string;
  quantity: number;
  unitPriceCents: number;
  subtotalExclCents: number;
  taxCents: number;
  subtotalInclCents: number;
}

export interface SelfInvoiceOrderPreviewDto {
  ticketCode: string;
  orderNumber: string;
  organizationName: string;
  branchName: string;
  paidAtIso: string;
  expiresAtIso: string;
  formaPagoCode: string;
  subtotalExclCents: number;
  taxCents: number;
  tipCents: number;
  totalCents: number;
  items: SelfInvoicePreviewItemDto[];
}

export interface SelfInvoiceStampedDto {
  satUuid: string;
  serie: string;
  folio: string;
  stampedAtIso: string;
  ticketCode: string;
  orderNumber: string;
  branchName: string;
  issuerRfc: string;
  issuerName: string;
  issuerRegimen: string;
  expeditionZip: string;
  receiverRfc: string;
  receiverName: string;
  receiverZip: string;
  receiverRegimen: string;
  usoCfdi: string;
  formaPago: string;
  metodoPago: string;
  subtotalCents: number;
  totalTaxesCents: number;
  totalCents: number;
  emailForCfdi: string;
  xmlPayload: string;
  items: SelfInvoicePreviewItemDto[];
}
