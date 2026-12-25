"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MonitorSmartphone } from "lucide-react";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  cn,
  toast,
} from "@dolphin/ui";
import { upsertKitchenStationAction } from "@/actions/kitchens";
import { esMxMessages } from "@/lib/i18n";
import { WorkModeField } from "./WorkModeField";
import type { KitchenCategoryOption, KitchenPrinterOption, KitchenStationItem } from "./types";

const NO_PRINTER = "__screen_only__";

interface KitchenFormProps {
  station: KitchenStationItem | null;
  stations: KitchenStationItem[];
  categories: KitchenCategoryOption[];
  printers: KitchenPrinterOption[];
  onClose: () => void;
}

function KitchenForm({ station, stations, categories, printers, onClose }: KitchenFormProps) {
  const router = useRouter();
  const [name, setName] = useState(station?.name ?? "");
  const [categoryIds, setCategoryIds] = useState<string[]>(station?.categoryIds ?? []);
  const [printerId, setPrinterId] = useState(station?.printerId ?? NO_PRINTER);
  const [workMode, setWorkMode] = useState(station?.workMode ?? "TEAM");
  const [isActive, setIsActive] = useState(station?.isActive ?? true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const ownerByCategory = new Map(
    stations
      .filter((other) => other.id !== station?.id && other.isActive)
      .flatMap((other) => other.categoryIds.map((id) => [id, other.name] as const)),
  );
  // A printer that is off stays in the list, so saving does not drop it unnoticed.
  const printerOptions =
    station?.printerId && !printers.some((printer) => printer.id === station.printerId)
      ? [...printers, { id: station.printerId, name: `${station.printerName} (apagada)` }]
      : printers;

  function toggleCategory(categoryId: string) {
    setCategoryIds((prev) =>
      prev.includes(categoryId) ? prev.filter((id) => id !== categoryId) : [...prev, categoryId],
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await upsertKitchenStationAction({
        id: station?.id,
        name,
        printerId: printerId === NO_PRINTER ? null : printerId,
        categoryIds,
        workMode,
        isActive,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(station ? "Cocina guardada" : "Cocina creada");
      onClose();
      router.refresh();
    } catch {
      setError("No pudimos guardar la cocina. Revisa tu conexión.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-4 flex flex-col gap-4">
      <FormField label="Nombre" required>
        <Input
          value={name}
          placeholder="Ej. Cocina fría"
          maxLength={40}
          disabled={submitting}
          onChange={(event) => setName(event.target.value)}
        />
      </FormField>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium text-[var(--ink-primary)]">
          ¿Qué categorías prepara?
        </legend>
        <div className="flex flex-wrap gap-2">
          {categories.map((category) => {
            const selected = categoryIds.includes(category.id);
            const owner = ownerByCategory.get(category.id);
            return (
              <button
                key={category.id}
                type="button"
                aria-pressed={selected}
                disabled={submitting}
                onClick={() => toggleCategory(category.id)}
                className={cn(
                  "spatial-focus-ring flex min-h-11 cursor-pointer flex-col justify-center rounded-[var(--radius-control)] border px-3 py-1.5 text-left text-sm font-medium",
                  selected
                    ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)]"
                    : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--ink-primary)]",
                )}
              >
                <span>{category.name}</span>
                {owner ? (
                  <span className="text-xs font-normal text-[var(--ink-secondary)]">
                    {selected ? `Se quita de ${owner}` : `Ahora en ${owner}`}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-[var(--ink-secondary)]">
          {station && station.dishNames.length > 0
            ? `También prepara: ${station.dishNames.join(", ")}.`
            : "Si un platillo va a otra cocina, cámbialo al editarlo en Menú."}
        </p>
      </fieldset>

      <WorkModeField value={workMode} disabled={submitting} onChange={setWorkMode} />

      <FormField label="Impresora">
        <Select value={printerId} onValueChange={setPrinterId} disabled={submitting}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_PRINTER}>Ninguna, solo pantalla</SelectItem>
            {printerOptions.map((printer) => (
              <SelectItem key={printer.id} value={printer.id}>
                {printer.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>

      {station ? (
        <>
          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 text-sm text-[var(--ink-primary)]">
            <span>Cocina activa</span>
            <Switch checked={isActive} onCheckedChange={setIsActive} disabled={submitting} />
          </label>
          {station.isActive ? (
            <Button asChild variant="glass" className="self-start">
              <Link href={`/cocina?cocina=${station.id}`}>
                <MonitorSmartphone className="h-4 w-4" aria-hidden="true" />
                <span>Abrir su pantalla</span>
              </Link>
            </Button>
          ) : null}
        </>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="rounded-[var(--radius-control)] border border-[var(--status-danger)] bg-[var(--status-danger-soft)] px-3 py-2 text-sm font-medium text-[var(--ink-primary)]"
        >
          {error}
        </p>
      ) : null}

      <DialogFooter>
        <Button type="button" variant="glass" disabled={submitting} onClick={onClose}>
          {esMxMessages.common.cancel}
        </Button>
        <Button type="submit" variant="primary" loading={submitting}>
          {esMxMessages.common.save}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function KitchenDialog({
  station,
  ...formProps
}: Omit<KitchenFormProps, "station"> & { station: KitchenStationItem | "new" | null }) {
  const editing = station === "new" ? null : station;
  return (
    <Dialog open={station !== null} onOpenChange={(open) => !open && formProps.onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{editing ? "Editar cocina" : "Nueva cocina"}</DialogTitle>
          <DialogDescription>Verá en su pantalla solo los platillos que prepara.</DialogDescription>
        </DialogHeader>
        {station ? (
          <KitchenForm key={editing?.id ?? "new"} station={editing} {...formProps} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
