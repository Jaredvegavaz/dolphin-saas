"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import {
  Badge,
  Button,
  FormField,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Switch,
  Textarea,
  toast,
} from "@dolphin/ui";
import { upsertCustomerAction } from "@/actions/crm-customers";
import { esMxMessages } from "@/lib/i18n";
import type { CrmLocationOptionDto, CustomerRowDto } from "./types";

interface CustomerFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customer: CustomerRowDto | null;
  locations: CrmLocationOptionDto[];
  activeLocationId: string;
  onSaved: (customer: CustomerRowDto) => void;
}

function CustomerFormBody({
  customer,
  locations,
  activeLocationId,
  onSaved,
  onClose,
}: {
  customer: CustomerRowDto | null;
  locations: CrmLocationOptionDto[];
  activeLocationId: string;
  onSaved: (customer: CustomerRowDto) => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const [fullName, setFullName] = useState(customer?.fullName ?? "");
  const [phoneE164, setPhoneE164] = useState(customer?.phoneE164 ?? "");
  const [email, setEmail] = useState(customer?.email ?? "");
  const [birthday, setBirthday] = useState(
    customer?.birthdayIso ? customer.birthdayIso.slice(0, 10) : "",
  );
  const [preferredLocationId, setPreferredLocationId] = useState(
    customer?.preferredLocationId ?? activeLocationId,
  );
  const [tags, setTags] = useState<string[]>(customer?.tags ?? []);
  const [tagDraft, setTagDraft] = useState("");
  const [marketingOptIn, setMarketingOptIn] = useState(
    customer?.marketingOptIn ?? false,
  );
  const [notes, setNotes] = useState(customer?.notes ?? "");
  const [submitting, setSubmitting] = useState(false);

  const handleAddTag = () => {
    const clean = tagDraft.trim();
    if (!clean) return;
    if (tags.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setTagDraft("");
      return;
    }
    setTags((prev) => [...prev, clean]);
    setTagDraft("");
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
  };

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    try {
      const res = await upsertCustomerAction({
        id: customer?.id,
        fullName,
        phoneE164: phoneE164 || null,
        email: email || null,
        birthday: birthday || null,
        preferredLocationId:
          preferredLocationId === "__none__" ? null : preferredLocationId,
        tags,
        marketingOptIn,
        notes: notes || null,
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      toast.success(esMxMessages.crm.messages.saved);
      onSaved(res.data);
      router.refresh();
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4 pb-4">
      <FormField label={esMxMessages.crm.fields.name} required>
        <Input
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Ej. Mariana Vázquez"
          required
        />
      </FormField>

      <div className="grid gap-3 sm:grid-cols-2">
        <FormField
          label={esMxMessages.crm.fields.phone}
          hint="10 dígitos (MX) o formato +52..."
        >
          <Input
            type="tel"
            value={phoneE164}
            onChange={(e) => setPhoneE164(e.target.value)}
            placeholder="+525512345678"
            className="tabular-nums"
          />
        </FormField>

        <FormField label={esMxMessages.crm.fields.email}>
          <Input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="cliente@ejemplo.mx"
          />
        </FormField>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label={esMxMessages.crm.fields.birthday}>
          <Input
            type="date"
            value={birthday}
            onChange={(e) => setBirthday(e.target.value)}
            className="tabular-nums"
          />
        </FormField>

        <FormField label="Sucursal preferida">
          <Select
            value={preferredLocationId}
            onValueChange={setPreferredLocationId}
          >
            <SelectTrigger>
              <SelectValue placeholder="Selecciona sucursal" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">Sin preferencia</SelectItem>
              {locations.map((loc) => (
                <SelectItem key={loc.id} value={loc.id}>
                  {loc.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      </div>

      <FormField label={esMxMessages.crm.fields.tags}>
        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            <Input
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddTag();
                }
              }}
              placeholder={esMxMessages.crm.fields.tagsPlaceholder}
            />
            <Button
              type="button"
              variant="glass"
              className="min-h-11 shrink-0"
              onClick={handleAddTag}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{esMxMessages.crm.actions.addTag}</span>
            </Button>
          </div>

          {tags.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <Badge key={tag} variant="occupied" size="md">
                  <span>{tag}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveTag(tag)}
                    aria-label={`Quitar etiqueta ${tag}`}
                    className="spatial-focus-ring ml-1 inline-flex h-5 w-5 items-center justify-center rounded-[var(--radius-tag)] hover:bg-[var(--surface-subtle)]"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </Badge>
              ))}
            </div>
          ) : null}
        </div>
      </FormField>

      <div className="flex items-center justify-between gap-3 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-3">
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-medium text-[var(--ink-primary)]">
            {esMxMessages.crm.fields.marketingOptIn}
          </span>
          <span className="text-xs text-[var(--ink-secondary)]">
            Permite enviar promociones de cumpleaños, cupones y recordatorios.
          </span>
        </div>
        <Switch
          checked={marketingOptIn}
          onCheckedChange={setMarketingOptIn}
          aria-label={esMxMessages.crm.fields.marketingOptIn}
        />
      </div>

      <FormField label={esMxMessages.crm.fields.notes}>
        <Textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Preferencias de mesa, alergias o comentarios del servicio..."
          rows={3}
        />
      </FormField>

      <SheetFooter className="pt-2">
        <Button
          type="button"
          variant="glass"
          className="min-h-11"
          onClick={onClose}
        >
          {esMxMessages.common.cancel}
        </Button>
        <Button
          type="submit"
          variant="primary"
          className="min-h-11"
          disabled={submitting}
        >
          {submitting ? "Guardando..." : esMxMessages.crm.actions.saveCustomer}
        </Button>
      </SheetFooter>
    </form>
  );
}

export function CustomerFormSheet({
  open,
  onOpenChange,
  customer,
  locations,
  activeLocationId,
  onSaved,
}: CustomerFormSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="max-w-xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle>
            {customer ? esMxMessages.crm.editCustomer : esMxMessages.crm.newCustomer}
          </SheetTitle>
          <SheetDescription>
            Registra teléfono, preferencias, etiquetas y consentimiento de promociones.
          </SheetDescription>
        </SheetHeader>

        {open ? (
          <CustomerFormBody
            key={customer?.id ?? "new"}
            customer={customer}
            locations={locations}
            activeLocationId={activeLocationId}
            onSaved={onSaved}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
