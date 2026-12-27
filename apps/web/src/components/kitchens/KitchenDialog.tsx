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
  cn,
  toast,
} from "@dolphin/ui";
import { upsertKitchenStationAction } from "@/actions/kitchens";
import { FormError } from "@/components/screen/FormError";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { SettingRow } from "@/components/screen/SettingRow";
import { esMxMessages } from "@/lib/i18n";
import { KitchenOutputField } from "./KitchenOutputField";
import { WorkModeField } from "./WorkModeField";
import type {
  KitchenCategoryOption,
  KitchenOutput,
  KitchenPrinterOption,
  KitchenStationItem,
} from "./types";

function currentOutput(station: KitchenStationItem | null): KitchenOutput {
  if (!station?.printerId) return "SCREEN";
  return station.usesScreen ? "BOTH" : "PRINTER";
}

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
  const [output, setOutput] = useState<KitchenOutput>(currentOutput(station));
  const [printerId, setPrinterId] = useState<string | null>(
    // With a single printer there is nothing to choose.
    station?.printerId ?? (printers.length === 1 ? printers[0]!.id : null),
  );
  const [workMode, setWorkMode] = useState(station?.workMode ?? "TEAM");
  const [isActive, setIsActive] = useState(station?.isActive ?? true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // One kitchen receives every dish, so there is nothing to share out.
  const isOnlyKitchen = !stations.some((other) => other.id !== station?.id && other.isActive);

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
    if (output !== "SCREEN" && !printerId) {
      setError("Elige la impresora de esta cocina, o déjala con pantalla.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await upsertKitchenStationAction({
        id: station?.id,
        name,
        printerId: output === "SCREEN" ? null : printerId,
        usesScreen: output !== "PRINTER",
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

      {isOnlyKitchen ? null : (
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
          {station && station.dishNames.length > 0 ? (
            <p className="text-xs text-[var(--ink-secondary)]">
              También prepara: {station.dishNames.join(", ")}.
            </p>
          ) : null}
        </fieldset>
      )}

      <KitchenOutputField
        output={output}
        printerId={printerId}
        printers={printerOptions}
        disabled={submitting}
        onOutputChange={setOutput}
        onPrinterChange={setPrinterId}
      />

      {station?.isActive && station.usesScreen ? (
        <Button asChild variant="glass" className="self-start">
          <Link href={`/cocina?cocina=${station.id}`}>
            <MonitorSmartphone className="h-4 w-4" aria-hidden="true" />
            <span>Abrir su pantalla</span>
          </Link>
        </Button>
      ) : null}

      {station || output !== "PRINTER" ? (
        <MoreOptions hint={station ? "Cómo trabaja y apagarla" : "Cómo trabaja"}>
          {/* On paper nobody marks who cooked, so there is nothing to choose. */}
          {output === "PRINTER" ? null : (
            <WorkModeField value={workMode} disabled={submitting} onChange={setWorkMode} />
          )}
          {station ? (
            <SettingRow
              label="Usar esta cocina"
              checked={isActive}
              disabled={submitting}
              onCheckedChange={setIsActive}
            />
          ) : null}
        </MoreOptions>
      ) : null}

      <FormError message={error} />

      <DialogFooter>
        <Button type="button" variant="ghost" disabled={submitting} onClick={onClose}>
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
          <DialogTitle>{editing ? editing.name : "Nueva cocina"}</DialogTitle>
          <DialogDescription>Dónde recibe sus pedidos.</DialogDescription>
        </DialogHeader>
        {station ? (
          <KitchenForm key={editing?.id ?? "new"} station={editing} {...formProps} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
