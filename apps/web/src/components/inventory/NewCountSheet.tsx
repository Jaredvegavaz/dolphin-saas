"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Button,
  FormField,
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
  toast,
} from "@dolphin/ui";
import { openStockCountAction } from "@/actions/inventory-counts";
import type { StorageZoneDto } from "./types";
import { reportActionFailure } from "@/lib/action-failure";

const EVERY_ZONE = "__all__";

interface NewCountSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  zones: StorageZoneDto[];
  onCreated: (sessionId: string) => void;
}

export function NewCountSheet({ open, onOpenChange, zones, onCreated }: NewCountSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="max-w-md">
        <SheetHeader>
          <SheetTitle>Nuevo conteo</SheetTitle>
          <SheetDescription>
            Puedes guardar el avance y seguir después.
          </SheetDescription>
        </SheetHeader>
        <NewCountForm zones={zones} onClose={() => onOpenChange(false)} onCreated={onCreated} />
      </SheetContent>
    </Sheet>
  );
}

function countNameFor(zone: StorageZoneDto | undefined): string {
  return zone ? `Conteo ${zone.name}` : "Conteo general";
}

function NewCountForm({
  zones,
  onClose,
  onCreated,
}: {
  zones: StorageZoneDto[];
  onClose: () => void;
  onCreated: (sessionId: string) => void;
}) {
  const router = useRouter();
  const [zoneId, setZoneId] = useState(zones[0]?.id ?? EVERY_ZONE);
  const [blindMode, setBlindMode] = useState(true);
  const [opening, setOpening] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setOpening(true);
    try {
      const res = await openStockCountAction({
        name: countNameFor(zones.find((zone) => zone.id === zoneId)),
        zoneId: zoneId === EVERY_ZONE ? null : zoneId,
        blindMode,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`Conteo iniciado (${res.data.lineCount} insumos)`);
      onCreated(res.data.sessionId);
      router.refresh();
    } catch (error) {
      reportActionFailure(error);
    } finally {
      setOpening(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
      <FormField label="¿Qué vas a contar?">
        <Select
          value={zoneId}
          onValueChange={setZoneId}
        >
          <SelectTrigger>
            <SelectValue placeholder="Zona" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={EVERY_ZONE}>Todo</SelectItem>
            {zones.map((zone) => (
              <SelectItem key={zone.id} value={zone.id}>
                {zone.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>

      <label className="flex min-h-11 items-center justify-between gap-3 rounded-[var(--radius-control)] bg-[var(--surface-subtle)] px-3 py-2">
        <span className="flex flex-col">
          <span className="text-sm font-medium text-[var(--ink-primary)]">
            No mostrar cuánto debería haber
          </span>
          <span className="text-xs text-[var(--ink-secondary)]">
            Para que cuenten de verdad, sin copiar el número
          </span>
        </span>
        <Switch checked={blindMode} onCheckedChange={setBlindMode} />
      </label>

      <SheetFooter>
        <Button type="button" variant="ghost" onClick={onClose} disabled={opening}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" loading={opening}>
          Empezar a contar
        </Button>
      </SheetFooter>
    </form>
  );
}
