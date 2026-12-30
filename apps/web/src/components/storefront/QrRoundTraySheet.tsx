"use client";

import { Send } from "lucide-react";
import {
  Button,
  FormField,
  Input,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@dolphin/ui";
import { formatMxn } from "@/components/pos/types";
import { StorefrontCartLinesList } from "./StorefrontCartLinesList";
import type { StorefrontCartDraftItem } from "./StorefrontItemSheet";
import { StorefrontPrivacyNote } from "./StorefrontPrivacyNote";
import type { PublicStorefrontHeaderDto } from "./types";

export function QrRoundTraySheet({
  open,
  onOpenChange,
  storefront,
  tableName,
  roundItems,
  roundSubtotalCents,
  customerName,
  onCustomerNameChange,
  orderNote,
  onOrderNoteChange,
  isSending,
  canSubmit,
  onUpdateQty,
  onRemoveItem,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  storefront: PublicStorefrontHeaderDto;
  tableName: string;
  roundItems: StorefrontCartDraftItem[];
  roundSubtotalCents: number;
  customerName: string;
  onCustomerNameChange: (val: string) => void;
  orderNote: string;
  onOrderNoteChange: (val: string) => void;
  isSending: boolean;
  canSubmit: boolean;
  onUpdateQty: (localId: string, qty: number) => void;
  onRemoveItem: (localId: string) => void;
  onSubmit: () => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex flex-col gap-4 overflow-y-auto sm:max-w-md"
      >
        <SheetHeader>
          <SheetTitle>Enviar ronda · {tableName}</SheetTitle>
          <SheetDescription>
            Estos platillos se enviarán directo a cocina y se sumarán a la cuenta de tu mesa.
          </SheetDescription>
        </SheetHeader>

        <StorefrontCartLinesList
          lines={roundItems}
          onUpdateQty={onUpdateQty}
          onRemoveItem={onRemoveItem}
        />

        <FormField label="Tu nombre (opcional)" htmlFor="qr-guest-name">
          <Input
            id="qr-guest-name"
            value={customerName}
            onChange={(e) => onCustomerNameChange(e.target.value)}
            placeholder="Para identificar tu pedido en mesa"
            maxLength={100}
          />
        </FormField>

        <FormField label="Nota general para cocina (opcional)" htmlFor="qr-kitchen-note">
          <Input
            id="qr-kitchen-note"
            value={orderNote}
            onChange={(e) => onOrderNoteChange(e.target.value)}
            placeholder="Ej. todo junto, alergias, etc."
            maxLength={240}
          />
        </FormField>

        <StorefrontPrivacyNote
          storefront={storefront}
          uses="tu nombre, si lo escribes, y tus notas para preparar y cobrar tu pedido"
        />

        <Separator />

        <div className="flex items-center justify-between text-base font-semibold text-[var(--ink-primary)]">
          <span>Total de esta ronda</span>
          <span className="tabular-nums">{formatMxn(roundSubtotalCents)}</span>
        </div>

        <Button
          variant="primary"
          size="lg"
          loading={isSending}
          disabled={!canSubmit}
          onClick={onSubmit}
          className="w-full"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          <span>Enviar a cocina · {formatMxn(roundSubtotalCents)}</span>
        </Button>
      </SheetContent>
    </Sheet>
  );
}
