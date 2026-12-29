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
  Textarea,
  toast,
} from "@dolphin/ui";
import { upsertCustomerAction } from "@/actions/crm-customers";
import { FormError } from "@/components/screen/FormError";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { SettingRow } from "@/components/screen/SettingRow";
import { esMxMessages } from "@/lib/i18n";
import { formatPhone } from "@/lib/phone";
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
  const [phoneE164, setPhoneE164] = useState(formatPhone(customer?.phoneE164 ?? null));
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
  const [error, setError] = useState<string | null>(null);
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
    setError(null);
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
        setError(res.error);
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

      <FormField label={esMxMessages.crm.fields.phone}>
        <Input
          type="tel"
          value={phoneE164}
          onChange={(e) => setPhoneE164(e.target.value)}
          placeholder="55 1234 5678"
          className="tabular-nums"
        />
      </FormField>

      <MoreOptions hint="Correo, cumpleaños, notas y etiquetas">
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label={esMxMessages.crm.fields.email}>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="cliente@ejemplo.mx"
            />
          </FormField>
          <FormField label={esMxMessages.crm.fields.birthday}>
            <Input
              type="date"
              value={birthday}
              onChange={(e) => setBirthday(e.target.value)}
              className="tabular-nums"
            />
          </FormField>
        </div>

        <FormField label={esMxMessages.crm.fields.notes}>
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ej. Prefiere la terraza, alergia a nueces"
            rows={2}
          />
        </FormField>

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

        {locations.length > 1 ? (
          <FormField label="Sucursal que visita">
            <Select value={preferredLocationId} onValueChange={setPreferredLocationId}>
              <SelectTrigger>
                <SelectValue placeholder="Elige" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">Cualquiera</SelectItem>
                {locations.map((loc) => (
                  <SelectItem key={loc.id} value={loc.id}>
                    {loc.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
        ) : null}

        <SettingRow
          label="Acepta recibir promociones"
          checked={marketingOptIn}
          onCheckedChange={setMarketingOptIn}
        />
      </MoreOptions>

      <FormError message={error} />
      <SheetFooter className="pt-2">
        <Button
          type="button"
          variant="ghost"
          onClick={onClose}
        >
          {esMxMessages.common.cancel}
        </Button>
        <Button
          type="submit"
          variant="primary"
          loading={submitting}
        >
          Guardar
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
            Con el nombre basta. El teléfono ayuda a encontrarlo después.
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
