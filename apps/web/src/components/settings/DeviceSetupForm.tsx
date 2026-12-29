"use client";

import { useState } from "react";
import { Printer, UserRound } from "lucide-react";
import { Button, cn, DolphinLogo, GlassPanel, Switch, toast } from "@dolphin/ui";
import { clearDeviceUseAction, saveDeviceUseAction } from "@/actions/device";
import { setPrinterConnected, type ConnectablePrinter } from "@/components/printing/connect-printer";
import { usePrintDevice } from "@/components/printing/print-device";
import { ScreenHeader } from "@/components/screen/ScreenHeader";
import { DOLPHIN_APPS, type DeviceUse } from "@/lib/apps";
import { useActionTransition } from "@/lib/use-action-transition";

const CHOICES: readonly { use: DeviceUse; description: string }[] = [
  { use: "caja", description: "Vender, cobrar y hacer el corte" },
  { use: "cocina", description: "Ver las comandas y marcar lo que ya salió" },
  { use: "meseros", description: "Una tableta que comparten en el salón" },
];

interface DeviceSetupFormProps {
  placeName: string;
  currentUse: DeviceUse | null;
  printers: ConnectablePrinter[];
}

export function DeviceSetupForm({ placeName, currentUse, printers }: DeviceSetupFormProps) {
  const [use, setUse] = useState<DeviceUse>(currentUse ?? "caja");
  const [signOut, setSignOut] = useState(true);
  const [isPending, startTransition] = useActionTransition();
  const printDevice = usePrintDevice();
  const connectedIds = new Set(printDevice.printerIds);
  const printsHere = printers.some((printer) => connectedIds.has(printer.id));
  const waitingForCable = printsHere
    ? printers.filter((printer) => printer.driverType === "WEB_USB" && !connectedIds.has(printer.id))
    : [];

  async function handlePrintersChange(next: boolean) {
    // The browser only lets one cable printer be chosen per click, so those get their own button.
    const direct = printers.filter((printer) => !next || printer.driverType !== "WEB_USB");
    const targets = direct.length > 0 ? direct : printers.slice(0, 1);
    for (const printer of targets) await setPrinterConnected(printer, next);
  }

  function run(action: () => ReturnType<typeof saveDeviceUseAction>) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      // A full load: the installed icon and the session of the next screen are different ones.
      window.location.assign(result.redirectTo);
    });
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 py-2 sm:py-6">
      <div className="flex flex-col gap-1.5">
        <ScreenHeader title="¿Para qué se va a usar este equipo?" backHref="/app/configuracion" />
        <p className="text-base text-[var(--ink-muted)]">
          Se elige una vez. Después, este equipo siempre abre en su pantalla. {placeName}.
        </p>
      </div>

      <fieldset className="flex flex-col gap-3" disabled={isPending}>
        <legend className="sr-only">Uso de este equipo</legend>
        {CHOICES.map((choice) => {
          const isSelected = use === choice.use;
          return (
            <label
              key={choice.use}
              className={cn(
                "flex cursor-pointer items-center gap-4 rounded-[var(--radius-card)] bg-[var(--glass-plane-2)] p-4",
                "focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--accent-primary)]",
                isSelected
                  ? "shadow-[0_0_0_2px_var(--accent-primary)]"
                  : "shadow-[var(--surface-line)] hover:bg-[var(--surface-subtle)]",
              )}
            >
              <DolphinLogo app={choice.use} variant="markOnly" size="lg" label="" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-lg font-semibold">{DOLPHIN_APPS[choice.use].name}</span>
                <span className="text-sm text-[var(--ink-muted)]">{choice.description}</span>
              </span>
              <input
                type="radio"
                name="device-use"
                value={choice.use}
                checked={isSelected}
                onChange={() => setUse(choice.use)}
                className="h-5 w-5 shrink-0 accent-[var(--accent-primary)]"
              />
            </label>
          );
        })}
      </fieldset>

      <GlassPanel plane={2} radius="card" className="divide-y divide-[var(--border-subtle)]">
        {printers.length > 0 ? (
          <div className="flex flex-col gap-3 p-4">
            <label className="flex cursor-pointer items-center gap-4">
              <Printer className="h-6 w-6 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-base font-medium">Este equipo también controla las impresoras</span>
                <span className="text-sm text-[var(--ink-muted)]">Déjalo prendido durante el servicio.</span>
              </span>
              <Switch
                checked={printsHere}
                disabled={isPending}
                onCheckedChange={(next) => void handlePrintersChange(next)}
                aria-label="Este equipo también controla las impresoras"
              />
            </label>
            {waitingForCable.map((printer) => (
              <Button
                key={printer.id}
                type="button"
                variant="glass"
                className="self-start sm:ml-10"
                onClick={() => void setPrinterConnected(printer, true)}
              >
                Conectar {printer.name} por cable
              </Button>
            ))}
          </div>
        ) : null}
        <label className="flex cursor-pointer items-center gap-4 p-4">
          <UserRound className="h-6 w-6 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-base font-medium">Cerrar mi sesión en este equipo</span>
            <span className="text-sm text-[var(--ink-muted)]">Cada quien entra con su PIN.</span>
          </span>
          <Switch
            checked={signOut}
            disabled={isPending}
            onCheckedChange={setSignOut}
            aria-label="Cerrar mi sesión en este equipo"
          />
        </label>
      </GlassPanel>

      <div className="flex flex-col gap-2">
        <Button
          type="button"
          size="lg"
          loading={isPending}
          onClick={() => run(() => saveDeviceUseAction({ use, signOut }))}
        >
          Guardar y abrir {DOLPHIN_APPS[use].name}
        </Button>
        {currentUse ? (
          <Button
            type="button"
            variant="ghost"
            disabled={isPending}
            onClick={() => run(clearDeviceUseAction)}
          >
            Ya no es un equipo compartido
          </Button>
        ) : null}
      </div>
    </div>
  );
}
