"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Check, Copy, ExternalLink, Globe } from "lucide-react";
import {
  Button,
  FormField,
  GlassPanel,
  Input,
  StatusPill,
  Switch,
  Textarea,
  toast,
} from "@dolphin/ui";
import { upsertStorefrontConfigAction } from "@/actions/storefront-admin-actions";
import { ConfigDeliveryWebhookCard } from "./ConfigDeliveryWebhookCard";
import type { AdminStorefrontConfigDto } from "./types";

export function ConfigStorefrontTab({
  initialConfig,
  branchName,
  canManage,
  onConfigSaved,
}: {
  initialConfig: AdminStorefrontConfigDto;
  branchName: string;
  canManage: boolean;
  onConfigSaved: (next: AdminStorefrontConfigDto) => void;
}) {
  const [config, setConfig] = useState(initialConfig);
  const [slug, setSlug] = useState(initialConfig.slug);
  const [isPublished, setIsPublished] = useState(initialConfig.isPublished);
  const [tagline, setTagline] = useState(initialConfig.tagline ?? "");
  const [pickupEnabled, setPickupEnabled] = useState(initialConfig.pickupEnabled);
  const [deliveryEnabled, setDeliveryEnabled] = useState(
    initialConfig.deliveryEnabled,
  );
  const [qrSelfOrderEnabled, setQrSelfOrderEnabled] = useState(
    initialConfig.qrSelfOrderEnabled,
  );
  const [prepMinutes, setPrepMinutes] = useState(
    String(initialConfig.prepTimeMinutesDefault),
  );
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [isSaving, startSave] = useTransition();

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const liveStorefrontPath = `/r/${config.slug}`;
  const liveStorefrontUrl = origin
    ? `${origin}${liveStorefrontPath}`
    : liveStorefrontPath;

  async function handleCopyStorefrontUrl() {
    try {
      await navigator.clipboard.writeText(liveStorefrontUrl);
      setCopiedUrl(true);
      toast.success("Enlace copiado al portapapeles");
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      toast.error("No pudimos copiar al portapapeles");
    }
  }

  function handleSave() {
    const parsedMinutes = Number.parseInt(prepMinutes, 10);
    startSave(async () => {
      const res = await upsertStorefrontConfigAction({
        slug: slug.trim().toLowerCase(),
        isPublished,
        tagline: tagline.trim() || null,
        pickupEnabled,
        deliveryEnabled,
        qrSelfOrderEnabled,
        prepTimeMinutesDefault: Number.isFinite(parsedMinutes)
          ? parsedMinutes
          : 25,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setConfig(res.data.storefront);
      setSlug(res.data.storefront.slug);
      onConfigSaved(res.data.storefront);
      toast.success("Configuración de tienda guardada");
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <GlassPanel plane={2} radius="card" className="flex flex-col gap-5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)]">
              <Globe className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                Tienda en línea · {branchName}
              </h2>
              <p className="text-xs text-[var(--ink-secondary)]">
                Configura tu enlace público, modalidades de entrega y tiempo de preparación.
              </p>
            </div>
          </div>

          <StatusPill
            variant={config.id && config.isPublished ? "available" : "warning"}
            size="md"
          >
            {config.id
              ? config.isPublished
                ? "Publicada"
                : "Pausada"
              : "Sin guardar"}
          </StatusPill>
        </div>

        <GlassPanel
          plane={1}
          radius="control"
          className="flex flex-wrap items-center justify-between gap-3 p-3.5"
        >
          <div className="min-w-0">
            <span className="text-xs text-[var(--ink-secondary)]">
              Enlace público de pedidos
            </span>
            <p className="truncate font-mono text-sm font-semibold text-[var(--ink-primary)]">
              {liveStorefrontUrl}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="glass"
              size="sm"
              onClick={handleCopyStorefrontUrl}
            >
              {copiedUrl ? (
                <Check
                  className="h-4 w-4 text-[var(--status-available)]"
                  aria-hidden="true"
                />
              ) : (
                <Copy className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Copiar enlace</span>
            </Button>
            {config.id && config.isPublished ? (
              <Button variant="brand" size="sm" asChild>
                <Link href={liveStorefrontPath} target="_blank" rel="noreferrer">
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  <span>Abrir tienda</span>
                </Link>
              </Button>
            ) : null}
          </div>
        </GlassPanel>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Dirección de tu tienda"
            htmlFor="cfg-slug"
            hint="Así termina el enlace de tu tienda: /r/tu-restaurante"
          >
            <Input
              id="cfg-slug"
              value={slug}
              disabled={!canManage}
              onChange={(e) =>
                setSlug(
                  e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-"),
                )
              }
              placeholder="casa-marea-roma"
              maxLength={80}
            />
          </FormField>

          <FormField
            label="Tiempo de preparación predeterminado (min)"
            htmlFor="cfg-prep"
          >
            <Input
              id="cfg-prep"
              type="number"
              min={5}
              max={180}
              disabled={!canManage}
              value={prepMinutes}
              onChange={(e) => setPrepMinutes(e.target.value)}
            />
          </FormField>
        </div>

        <FormField label="Lema o descripción breve" htmlFor="cfg-tagline">
          <Textarea
            id="cfg-tagline"
            rows={2}
            disabled={!canManage}
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            placeholder="Cocina de mar contemporánea directa de nuestra barra a tu mesa"
            maxLength={160}
          />
        </FormField>

        <div className="grid gap-3 sm:grid-cols-2">
          <GlassPanel
            plane={1}
            radius="control"
            className="flex items-center justify-between gap-3 p-3.5"
          >
            <div>
              <p className="text-sm font-medium text-[var(--ink-primary)]">
                Tienda publicada
              </p>
              <p className="text-xs text-[var(--ink-secondary)]">
                Visible para comensales en /r/{slug || "..."}
              </p>
            </div>
            <Switch
              checked={isPublished}
              disabled={!canManage}
              onCheckedChange={setIsPublished}
              aria-label="Tienda publicada"
            />
          </GlassPanel>

          <GlassPanel
            plane={1}
            radius="control"
            className="flex items-center justify-between gap-3 p-3.5"
          >
            <div>
              <p className="text-sm font-medium text-[var(--ink-primary)]">
                Recoger en sucursal (Pickup)
              </p>
              <p className="text-xs text-[var(--ink-secondary)]">
                Permite pedidos para recoger en mostrador
              </p>
            </div>
            <Switch
              checked={pickupEnabled}
              disabled={!canManage}
              onCheckedChange={setPickupEnabled}
              aria-label="Recoger en sucursal"
            />
          </GlassPanel>

          <GlassPanel
            plane={1}
            radius="control"
            className="flex items-center justify-between gap-3 p-3.5"
          >
            <div>
              <p className="text-sm font-medium text-[var(--ink-primary)]">
                Entrega a domicilio
              </p>
              <p className="text-xs text-[var(--ink-secondary)]">
                Valida códigos postales según tus zonas
              </p>
            </div>
            <Switch
              checked={deliveryEnabled}
              disabled={!canManage}
              onCheckedChange={setDeliveryEnabled}
              aria-label="Entrega a domicilio"
            />
          </GlassPanel>

          <GlassPanel
            plane={1}
            radius="control"
            className="flex items-center justify-between gap-3 p-3.5"
          >
            <div>
              <p className="text-sm font-medium text-[var(--ink-primary)]">
                Auto-pedido QR en mesa
              </p>
              <p className="text-xs text-[var(--ink-secondary)]">
                Permite enviar rondas desde /r/{slug || "..."}/mesa/...
              </p>
            </div>
            <Switch
              checked={qrSelfOrderEnabled}
              disabled={!canManage}
              onCheckedChange={setQrSelfOrderEnabled}
              aria-label="Auto-pedido QR en mesa"
            />
          </GlassPanel>
        </div>

        {canManage ? (
          <div className="flex justify-end">
            <Button
              variant="primary"
              size="md"
              loading={isSaving}
              onClick={handleSave}
            >
              Guardar configuración
            </Button>
          </div>
        ) : null}
      </GlassPanel>

      <ConfigDeliveryWebhookCard
        config={config}
        canManage={canManage}
        onSecretRotated={(next) => {
          setConfig(next);
          onConfigSaved(next);
        }}
      />
    </div>
  );
}
