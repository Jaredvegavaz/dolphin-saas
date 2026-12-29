"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { buildCustomerReceipt } from "@dolphin/printing";
import { Button, FormField, GlassPanel, Textarea } from "@dolphin/ui";
import { updateTicketSettingsAction } from "@/actions/settings";
import { FormError } from "@/components/screen/FormError";
import { ScreenHeader } from "@/components/screen/ScreenHeader";
import type { LocationSummary } from "@/lib/session";
import { TICKET_TEXT_MAX } from "@/schemas/settings";
import { AutoReceiptSetting } from "./AutoReceiptSetting";
import { useSettingsSave } from "./useSettingsSave";
import { TicketPaper } from "@/components/screen/TicketPaper";

/** A made-up bill, so the owner sees where each text goes. */
const SAMPLE = {
  folio: 12,
  orderNumber: "EJEMPLO-0012",
  tableNumber: "Mesa 4",
  createdAt: "2027-01-15T20:30:00.000Z",
  items: [
    { quantity: 3, name: "Taco al pastor", unitPriceCents: 2500, totalPriceCents: 7500 },
    { quantity: 1, name: "Agua de jamaica", unitPriceCents: 4100, totalPriceCents: 4100 },
  ],
  subtotalCents: 10000,
  taxBreakdown: [{ label: "IVA", amountCents: 1600 }],
  totalCents: 11600,
  payments: [{ methodLabel: "Efectivo", amountCents: 11600 }],
};

export function TicketSettingsForm({
  businessName,
  rfc,
  location,
  receiptPrinters,
}: {
  businessName: string;
  rfc: string | null;
  location: LocationSummary;
  receiptPrinters: readonly { id: string; name: string }[];
}) {
  const { saving, error, save } = useSettingsSave();
  const [header, setHeader] = useState(location.ticketHeader ?? "");
  const [footer, setFooter] = useState(location.ticketFooter ?? "");

  const preview = buildCustomerReceipt(
    {
      ...SAMPLE,
      businessName,
      rfc,
      address: location.address,
      phone: location.phone,
      timeZone: location.timezone,
      headerText: header.trim() || null,
      footerText: footer.trim() || null,
    },
    "80mm",
  ).text;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save(
      () => updateTicketSettingsAction({ ticketHeader: header, ticketFooter: footer }),
      "Ticket guardado",
    );
  }

  return (
    <GlassPanel plane={2} radius="window" className="flex flex-col gap-5 p-4 sm:p-6">
      <ScreenHeader title="Ticket del cliente" backHref="/app/configuracion" />
      <div className="max-w-2xl">
        <AutoReceiptSetting receiptPrinters={receiptPrinters} />
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <FormField label="Texto de arriba" hint="Debajo del nombre y la dirección.">
            <Textarea
              value={header}
              rows={2}
              maxLength={TICKET_TEXT_MAX}
              disabled={saving}
              placeholder="Ej. Cocina casera desde 1998"
              onChange={(event) => setHeader(event.target.value)}
            />
          </FormField>
          <FormField label="Texto de abajo" hint="Lo último que lee tu cliente.">
            <Textarea
              value={footer}
              rows={3}
              maxLength={TICKET_TEXT_MAX}
              disabled={saving}
              placeholder="Ej. ¡Gracias por tu visita! Síguenos en Instagram"
              onChange={(event) => setFooter(event.target.value)}
            />
          </FormField>
          <p className="text-sm text-[var(--ink-secondary)]">
            El nombre, el teléfono y la dirección se cambian en{" "}
            <Link
              href="/app/configuracion/sucursal"
              className="spatial-focus-ring font-medium text-[var(--accent-secondary)] underline"
            >
              Datos de la sucursal
            </Link>
            .
          </p>
          <FormError message={error} />
          <Button type="submit" variant="primary" loading={saving} className="self-start">
            Guardar
          </Button>
        </form>

        <figure className="flex min-w-0 flex-col gap-2">
          <figcaption className="text-sm font-medium text-[var(--ink-primary)]">
            Así se verá
          </figcaption>
          <TicketPaper text={preview} className="max-h-none" />
        </figure>
      </div>
    </GlassPanel>
  );
}
