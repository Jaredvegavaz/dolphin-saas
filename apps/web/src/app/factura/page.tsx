import type { Metadata } from "next";
import { SelfInvoicePortalClient } from "@/components/self-invoice/SelfInvoicePortalClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Autofacturación CFDI 4.0 · Dolphin",
  description:
    "Genera y descarga tu factura electrónica CFDI 4.0 a partir de tu ticket de consumo.",
};

function readFirstParam(
  value: string | string[] | undefined,
): string | undefined {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0];
  return undefined;
}

export default async function PublicSelfInvoicePage({
  searchParams,
}: {
  searchParams: Promise<{
    ticket?: string | string[];
    pin?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const initialTicketCode = readFirstParam(params.ticket) ?? "";
  const initialPinCode = readFirstParam(params.pin) ?? "";

  return (
    <SelfInvoicePortalClient
      initialTicketCode={initialTicketCode}
      initialPinCode={initialPinCode}
    />
  );
}
