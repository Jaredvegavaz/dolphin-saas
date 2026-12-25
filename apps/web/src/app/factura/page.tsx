import type { Metadata } from "next";
import { SelfInvoiceComingSoon } from "@/components/self-invoice/SelfInvoiceComingSoon";
import { SelfInvoicePortalClient } from "@/components/self-invoice/SelfInvoicePortalClient";
import { isCfdiAvailable } from "@/lib/cfdi-availability";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Autofacturación CFDI 4.0 · Dolphin",
  description:
    "Próximamente: tu factura electrónica CFDI 4.0 a partir de tu ticket de consumo.",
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
  if (!isCfdiAvailable()) {
    return <SelfInvoiceComingSoon />;
  }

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
