"use client";

import { useState } from "react";
import { Copy } from "lucide-react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  toast,
} from "@dolphin/ui";
import { rotateDeliveryWebhookSecretAction } from "@/actions/storefront-admin-actions";
import { esMxMessages } from "@/lib/i18n";
import { useActionTransition } from "@/lib/use-action-transition";
import { useOrigin } from "@/lib/use-origin";
import type { AdminStorefrontConfigDto } from "./types";

/** What the person who connects the delivery apps asks for. */
export function ConfigDeliveryAppsPanel({
  config,
  onSecretChanged,
}: {
  config: AdminStorefrontConfigDto;
  onSecretChanged: (next: AdminStorefrontConfigDto) => void;
}) {
  const origin = useOrigin();
  const [revealed, setRevealed] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [isRotating, startRotate] = useActionTransition();
  const secret = config.deliveryWebhookSecret;

  function handleRotate() {
    startRotate(async () => {
      const result = await rotateDeliveryWebhookSecretAction();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      onSecretChanged({
        ...config,
        hasWebhookSecret: true,
        webhookSecretMasked: result.data.webhookSecretMasked,
        deliveryWebhookSecret: result.data.deliveryWebhookSecret,
      });
      setRevealed(true);
      setConfirming(false);
      toast.success("Clave cambiada");
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-[var(--ink-secondary)]">
        Pásale estos datos a quien haga la conexión. Los pedidos se envían por POST con los
        encabezados <code className="break-all">x-dolphin-storefront-slug: {config.slug}</code> y{" "}
        <code className="break-all">x-dolphin-signature</code>.
      </p>
      <CopyRow label="Dirección" value={`${origin}/api/webhooks/delivery`} />
      <CopyRow
        label="Clave secreta"
        value={secret}
        shown={revealed && secret ? secret : (config.webhookSecretMasked ?? "Sin clave todavía")}
      />
      <div className="-ml-3 flex flex-wrap">
        {secret ? (
          <Button type="button" variant="ghost" onClick={() => setRevealed((value) => !value)}>
            {revealed ? "Ocultar clave" : "Mostrar clave"}
          </Button>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          className="text-[var(--status-danger)]"
          onClick={() => setConfirming(true)}
        >
          Cambiar clave
        </Button>
      </div>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>¿Cambiar la clave?</DialogTitle>
            <DialogDescription>
              Las apps conectadas dejan de mandar pedidos hasta que pongas la clave nueva en ellas.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setConfirming(false)}>
              {esMxMessages.common.cancel}
            </Button>
            <Button type="button" variant="danger" loading={isRotating} onClick={handleRotate}>
              Cambiar clave
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CopyRow({
  label,
  value,
  shown = value,
}: {
  label: string;
  value: string | null;
  shown?: string | null;
}) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(value ?? "");
      toast.success(`${label}: copiada`);
    } catch {
      toast.error("No pudimos copiarla");
    }
  }

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm text-[var(--ink-secondary)]">{label}</p>
        <p className="text-sm font-medium break-all text-[var(--ink-primary)]">{shown}</p>
      </div>
      {value ? (
        <Button
          type="button"
          variant="glass"
          size="icon"
          aria-label={`Copiar ${label.toLowerCase()}`}
          onClick={() => void copy()}
        >
          <Copy className="h-4 w-4" aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  );
}
