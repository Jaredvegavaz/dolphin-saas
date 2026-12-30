"use client";

import { useState } from "react";
import { BellRing, ChevronRight } from "lucide-react";
import {
  Button,
  GlassPanel,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@dolphin/ui";
import type { ReadyAlerts, ReadyAlertStatus } from "@/lib/ready-alerts/use-ready-alerts";

type VisibleStatus = Exclude<ReadyAlertStatus, "hidden">;

const STATUS_LABELS: Record<VisibleStatus, string> = {
  on: "Encendidos",
  off: "Apagados",
  blocked: "Bloqueados",
  "needs-install": "Falta un paso",
  "needs-update": "Falta actualizar",
  unsupported: "No disponibles",
};

const INTRO: Record<VisibleStatus, string> = {
  on: "Este teléfono suena cuando cocina termina un pedido, aunque esté bloqueado.",
  off: "Este teléfono puede sonar cuando cocina termina un pedido, aunque esté bloqueado.",
  blocked: "Este teléfono tiene bloqueadas las notificaciones de Dolphin.",
  "needs-install": "En iPhone, los avisos funcionan con Dolphin en tu pantalla de inicio.",
  "needs-update": "Tu iPhone necesita iOS 16.4 o una versión más nueva para recibir avisos.",
  unsupported: "Este navegador no puede recibir avisos. Abre Dolphin en Chrome.",
};

const STEPS: Partial<Record<VisibleStatus, readonly string[]>> = {
  "needs-install": [
    "En Safari, toca Compartir (el cuadro con la flecha hacia arriba).",
    "Elige «Agregar a inicio» y confirma.",
    "Abre Dolphin desde el ícono nuevo y entra otra vez.",
    "Enciende los avisos aquí mismo, en Más.",
  ],
  blocked: [
    "Abre los ajustes de tu teléfono y busca Notificaciones.",
    "Entra a Dolphin (o a Chrome, si no lo instalaste) y permite las notificaciones.",
    "Regresa a esta pantalla y enciende los avisos.",
  ],
  "needs-update": ["Abre Ajustes, General, Actualización de software."],
  on: [
    "Sube el volumen y quita el modo silencio y No molestar.",
    "El tono lo pone tu teléfono. En Android puedes cambiarlo: deja presionado un aviso y toca Configuración.",
  ],
};

/** Offered once at the top of the tables; afterwards it lives in "Más". */
export function ReadyAlertsCard({ alerts }: { alerts: ReadyAlerts }) {
  const [open, setOpen] = useState(false);
  const { status, shouldOffer } = alerts;
  if (!shouldOffer || (status !== "off" && status !== "needs-install")) return null;
  return (
    <GlassPanel plane={2} radius="card" className="flex flex-col gap-3 p-4">
      <div className="flex items-start gap-3">
        <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
        <div>
          <h2 className="text-base font-semibold text-[var(--ink-primary)]">
            Que tu teléfono suene cuando esté listo
          </h2>
          <p className="text-sm text-[var(--ink-secondary)]">
            Cocina termina tu pedido y te avisa, aunque el teléfono esté bloqueado.
          </p>
        </div>
      </div>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="primary"
          className="flex-1"
          loading={alerts.busy}
          onClick={() => (status === "off" ? void alerts.turnOn() : setOpen(true))}
        >
          {status === "off" ? "Encender avisos" : "Ver cómo"}
        </Button>
        <Button type="button" variant="ghost" onClick={alerts.postpone}>
          Ahora no
        </Button>
      </div>
      <ReadyAlertsSheet alerts={alerts} open={open} onOpenChange={setOpen} />
    </GlassPanel>
  );
}

export function ReadyAlertsRow({ alerts, className }: { alerts: ReadyAlerts; className: string }) {
  const [open, setOpen] = useState(false);
  if (alerts.status === "hidden") return null;
  return (
    <li>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        <BellRing className="h-5 w-5 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
        <span className="flex-1">Avisos de pedido listo</span>
        <span className="text-sm font-normal text-[var(--ink-muted)]">
          {STATUS_LABELS[alerts.status]}
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
      </button>
      <ReadyAlertsSheet alerts={alerts} open={open} onOpenChange={setOpen} />
    </li>
  );
}

function ReadyAlertsSheet({
  alerts,
  open,
  onOpenChange,
}: {
  alerts: ReadyAlerts;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { status, busy } = alerts;
  if (status === "hidden") return null;
  const steps = STEPS[status];
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="mx-auto max-w-2xl">
        <SheetHeader>
          <SheetTitle>Avisos de pedido listo</SheetTitle>
          <SheetDescription>{INTRO[status]}</SheetDescription>
        </SheetHeader>
        <div className="mt-4 flex flex-col gap-4 pb-[env(safe-area-inset-bottom)]">
          {steps ? (
            <ol className="flex list-decimal flex-col gap-2 pl-5 text-base text-[var(--ink-primary)]">
              {steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          ) : null}
          {status === "off" || status === "blocked" ? (
            <Button
              type="button"
              variant="primary"
              size="lg"
              loading={busy}
              onClick={() => void alerts.turnOn()}
            >
              Encender avisos
            </Button>
          ) : null}
          {status === "on" ? (
            <>
              <Button
                type="button"
                variant="primary"
                size="lg"
                loading={busy}
                onClick={() => void alerts.test()}
              >
                Probar en 5 segundos
              </Button>
              <Button type="button" variant="ghost" disabled={busy} onClick={() => void alerts.turnOff()}>
                Apagar avisos en este teléfono
              </Button>
            </>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}
