"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Ban } from "lucide-react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Input,
  toast,
} from "@dolphin/ui";
import { snoozeMenuItemAction } from "@/actions/catalog-snooze";
import { esMxMessages } from "@/lib/i18n";
import type { SnoozeDuration } from "@/schemas/catalog";
import type { CatalogMenuItemDto } from "./types";

const DURATION_OPTIONS: ReadonlyArray<{
  value: SnoozeDuration;
  label: string;
  hint: string;
}> = [
  {
    value: "2h",
    label: esMxMessages.catalog.snooze.forHours.replace("{hours}", "2"),
    hint: "Se rehabilita en 2 horas",
  },
  {
    value: "end_of_day",
    label: "Fin del día",
    hint: "Hasta las 23:59 de hoy",
  },
  {
    value: "indefinite",
    label: "Indefinido",
    hint: esMxMessages.catalog.snooze.indefinite,
  },
];

function SnoozeForm({
  item,
  locationName,
  onClose,
}: {
  item: CatalogMenuItemDto;
  locationName: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [duration, setDuration] = useState<SnoozeDuration>("end_of_day");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    try {
      const res = await snoozeMenuItemAction({
        menuItemId: item.id,
        duration,
        reason: reason.trim() || null,
      });
      if (!res.ok) {
        toast.error(res.error);
        setSubmitting(false);
        return;
      }
      toast.success(`"${item.name}" marcado como agotado en ${locationName}`);
      onClose();
      router.refresh();
    } catch {
      toast.error("No pudimos actualizar el estado del platillo");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium text-[var(--ink-primary)]">
          {esMxMessages.catalog.snooze.duration}
        </span>
        <div className="grid gap-2 sm:grid-cols-3">
          {DURATION_OPTIONS.map((opt) => {
            const active = duration === opt.value;
            return (
              <Button
                key={opt.value}
                type="button"
                variant={active ? "brand" : "glass"}
                shape="control"
                disabled={submitting}
                onClick={() => setDuration(opt.value)}
                className="h-auto flex-col items-start gap-0.5 px-3 py-2.5 text-left"
              >
                <span className="text-sm font-semibold">{opt.label}</span>
                <span
                  className={
                    active
                      ? "text-xs text-[var(--accent-secondary-foreground)] opacity-85"
                      : "text-xs text-[var(--ink-secondary)]"
                  }
                >
                  {opt.hint}
                </span>
              </Button>
            );
          })}
        </div>
      </div>

      <FormField label={`${esMxMessages.catalog.snooze.reason} (${esMxMessages.common.optional})`}>
        <Input
          placeholder={esMxMessages.catalog.snooze.reasonPlaceholder}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={submitting}
          maxLength={160}
        />
      </FormField>

      <DialogFooter>
        <Button type="button" variant="glass" disabled={submitting} onClick={onClose}>
          {esMxMessages.common.cancel}
        </Button>
        <Button type="submit" variant="danger" loading={submitting}>
          <Ban className="h-4 w-4" aria-hidden="true" />
          <span>Confirmar agotado</span>
        </Button>
      </DialogFooter>
    </form>
  );
}

export function SnoozeItemDialog({
  item,
  locationName,
  onClose,
}: {
  item: CatalogMenuItemDto | null;
  locationName: string;
  onClose: () => void;
}) {
  return (
    <Dialog open={item !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{esMxMessages.catalog.snooze.markSnoozed}</DialogTitle>
          <DialogDescription>
            {item
              ? `Nadie podrá pedir "${item.name}" en ${locationName} hasta que vuelva a haber.`
              : ""}
          </DialogDescription>
        </DialogHeader>

        {item ? (
          <SnoozeForm key={item.id} item={item} locationName={locationName} onClose={onClose} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
