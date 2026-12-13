"use client";

import { useState, useTransition } from "react";
import { Check, Copy, Eye, EyeOff, RefreshCw, Webhook } from "lucide-react";
import { Button, GlassPanel, Separator, toast } from "@dolphin/ui";
import { rotateDeliveryWebhookSecretAction } from "@/actions/storefront-admin-actions";
import type { AdminStorefrontConfigDto } from "./types";

export function ConfigDeliveryWebhookCard({
  config,
  canManage,
  onSecretRotated,
}: {
  config: AdminStorefrontConfigDto;
  canManage: boolean;
  onSecretRotated: (next: AdminStorefrontConfigDto) => void;
}) {
  const [revealedSecret, setRevealedSecret] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isRotating, startRotate] = useTransition();

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const webhookPath = "/api/webhooks/delivery";
  const webhookUrl = origin ? `${origin}${webhookPath}` : webhookPath;

  async function copyText(key: string, value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      toast.success(`${label} copiado al portapapeles`);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      toast.error("No pudimos copiar al portapapeles");
    }
  }

  function handleRotateSecret() {
    startRotate(async () => {
      const res = await rotateDeliveryWebhookSecretAction();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      onSecretRotated({
        ...config,
        hasWebhookSecret: true,
        webhookSecretMasked: res.data.webhookSecretMasked,
        deliveryWebhookSecret: res.data.deliveryWebhookSecret,
      });
      setRevealedSecret(true);
      toast.success("Secreto HMAC rotado correctamente");
    });
  }

  return (
    <GlassPanel plane={2} radius="card" className="flex flex-col gap-4 p-5">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)]">
          <Webhook className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h3 className="text-base font-semibold text-[var(--ink-primary)]">
            Integración de apps de entrega (Rappi · DiDi · Uber)
          </h3>
          <p className="text-xs text-[var(--ink-secondary)]">
            Envía POST con headers <code className="font-mono">x-dolphin-storefront-slug: {config.slug}</code> y <code className="font-mono">x-dolphin-signature</code>.
          </p>
        </div>
      </div>

      <GlassPanel
        plane={1}
        radius="control"
        className="flex flex-wrap items-center justify-between gap-3 p-3.5"
      >
        <div className="min-w-0">
          <span className="text-xs text-[var(--ink-secondary)]">
            URL del webhook
          </span>
          <p className="truncate font-mono text-xs font-semibold text-[var(--ink-primary)]">
            {webhookUrl}
          </p>
        </div>
        <Button
          variant="glass"
          size="sm"
          onClick={() => copyText("webhook-url", webhookUrl, "URL de webhook")}
        >
          {copiedKey === "webhook-url" ? (
            <Check
              className="h-4 w-4 text-[var(--status-available)]"
              aria-hidden="true"
            />
          ) : (
            <Copy className="h-4 w-4" aria-hidden="true" />
          )}
          <span>Copiar URL</span>
        </Button>
      </GlassPanel>

      <Separator />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="text-xs text-[var(--ink-secondary)]">
            Secreto HMAC
          </span>
          <p className="font-mono text-sm font-semibold text-[var(--ink-primary)]">
            {!config.hasWebhookSecret
              ? "Se generará al guardar la tienda"
              : revealedSecret && config.deliveryWebhookSecret
                ? config.deliveryWebhookSecret
                : (config.webhookSecretMasked ?? "••••••••••••")}
          </p>
        </div>

        {canManage ? (
          <div className="flex flex-wrap items-center gap-2">
            {config.deliveryWebhookSecret ? (
              <>
                <Button
                  variant="glass"
                  size="sm"
                  onClick={() => setRevealedSecret((v) => !v)}
                >
                  {revealedSecret ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{revealedSecret ? "Ocultar" : "Mostrar"}</span>
                </Button>
                <Button
                  variant="glass"
                  size="sm"
                  onClick={() =>
                    copyText(
                      "hmac-secret",
                      config.deliveryWebhookSecret ?? "",
                      "Secreto HMAC",
                    )
                  }
                >
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Copiar</span>
                </Button>
              </>
            ) : null}

            <Button
              variant="danger"
              size="sm"
              loading={isRotating}
              disabled={!config.id}
              onClick={handleRotateSecret}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Rotar secreto</span>
            </Button>
          </div>
        ) : null}
      </div>
    </GlassPanel>
  );
}
