"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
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
  toast,
} from "@dolphin/ui";
import { openStockCountAction } from "@/actions/inventory-counts";
import type { StorageZoneDto } from "./types";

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
            Elige qué zona vas a contar. Puedes guardar el avance y seguir después.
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
  const [name, setName] = useState(() => countNameFor(zones[0]));
  const [blindMode, setBlindMode] = useState(true);
  const [opening, setOpening] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setOpening(true);
    try {
      const res = await openStockCountAction({
        name,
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
    } catch {
      toast.error("No pudimos iniciar el conteo");
    } finally {
      setOpening(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 flex flex-1 flex-col gap-4">
      <FormField label="Zona">
        <Select
          value={zoneId}
          onValueChange={(value) => {
            setZoneId(value);
            setName(countNameFor(zones.find((zone) => zone.id === value)));
          }}
        >
          <SelectTrigger>
            <SelectValue placeholder="Zona" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={EVERY_ZONE}>Todas las zonas</SelectItem>
            {zones.map((zone) => (
              <SelectItem key={zone.id} value={zone.id}>
                {zone.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>

      <FormField label="Nombre" required>
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Ej. Conteo semanal Cámara Fría"
          required
        />
      </FormField>

      <label className="flex min-h-11 items-center justify-between gap-3 rounded-[var(--radius-control)] bg-[var(--surface-subtle)] px-3 py-2">
        <span className="flex flex-col">
          <span className="text-sm font-medium text-[var(--ink-primary)]">
            Contar sin ver la existencia esperada
          </span>
          <span className="text-xs text-[var(--ink-secondary)]">
            Así el conteo no se copia del sistema
          </span>
        </span>
        <Switch checked={blindMode} onCheckedChange={setBlindMode} />
      </label>

      <SheetFooter>
        <Button type="button" variant="glass" onClick={onClose} disabled={opening}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" loading={opening}>
          Iniciar conteo
        </Button>
      </SheetFooter>
    </form>
  );
}
