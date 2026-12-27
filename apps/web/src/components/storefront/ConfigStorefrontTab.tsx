"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Copy, ExternalLink } from "lucide-react";
import { Button, FormField, Input, Textarea, toast } from "@dolphin/ui";
import { upsertStorefrontConfigAction } from "@/actions/storefront-admin-actions";
import { FormError } from "@/components/screen/FormError";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { SettingRow } from "@/components/screen/SettingRow";
import { useSettingsSave } from "@/components/settings/useSettingsSave";
import { useOrigin } from "@/lib/use-origin";
import { ConfigDeliveryAppsPanel } from "./ConfigDeliveryAppsPanel";
import type { AdminStorefrontConfigDto } from "./types";

const DEFAULT_PREP_MINUTES = 25;

/** The restaurant's page for ordering: on or off, how people can order, and its link. */
export function ConfigStorefrontTab({
  config,
  usesTables,
  canManage,
  onSaved,
}: {
  config: AdminStorefrontConfigDto;
  usesTables: boolean;
  canManage: boolean;
  onSaved: (next: AdminStorefrontConfigDto) => void;
}) {
  const { saving, error, save } = useSettingsSave();
  const origin = useOrigin();
  const [slug, setSlug] = useState(config.slug);
  const [tagline, setTagline] = useState(config.tagline ?? "");
  const [prepMinutes, setPrepMinutes] = useState(String(config.prepTimeMinutesDefault));
  const isLive = config.id !== null && config.isPublished;
  const path = `/r/${config.slug}`;
  const disabled = !canManage || saving;

  /** Switches save at once; the texts wait for their button. */
  function saveConfig(change: Partial<AdminStorefrontConfigDto>, message: string) {
    const minutes = Number.parseInt(prepMinutes, 10);
    void save(async () => {
      const result = await upsertStorefrontConfigAction({
        slug: config.slug,
        isPublished: config.isPublished,
        tagline: config.tagline,
        pickupEnabled: config.pickupEnabled,
        deliveryEnabled: config.deliveryEnabled,
        qrSelfOrderEnabled: config.qrSelfOrderEnabled,
        prepTimeMinutesDefault: Number.isFinite(minutes) ? minutes : DEFAULT_PREP_MINUTES,
        ...change,
      });
      if (!result.ok) return result;
      onSaved(result.data.storefront);
      setSlug(result.data.storefront.slug);
      return { ok: true };
    }, message);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    saveConfig({ slug: slug.trim(), tagline: tagline.trim() || null }, "Página guardada");
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${origin}${path}`);
      toast.success("Enlace copiado");
    } catch {
      toast.error("No pudimos copiar el enlace");
    }
  }

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <SettingRow
        label="Recibir pedidos en línea"
        description={
          isLive
            ? "Tu página está abierta. Los pedidos llegan a Pedidos y a la cocina."
            : "Enciéndelo cuando tu menú y tus precios estén listos."
        }
        checked={isLive}
        disabled={disabled}
        onCheckedChange={(next) =>
          saveConfig({ isPublished: next }, next ? "Tu página ya recibe pedidos" : "Página cerrada")
        }
      />

      {isLive ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 basis-60 text-sm font-medium break-all text-[var(--ink-primary)]">
            {origin}
            {path}
          </p>
          <Button type="button" variant="glass" size="sm" onClick={() => void copyLink()}>
            <Copy className="h-4 w-4" aria-hidden="true" />
            <span>Copiar enlace</span>
          </Button>
          <Button asChild variant="glass" size="sm">
            <Link href={path} target="_blank" rel="noreferrer">
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              <span>Ver</span>
            </Link>
          </Button>
        </div>
      ) : null}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium text-[var(--ink-primary)]">
          Tus clientes pueden pedir
        </legend>
        <SettingRow
          label="Para recoger"
          checked={config.pickupEnabled}
          disabled={disabled}
          onCheckedChange={(next) => saveConfig({ pickupEnabled: next }, "Guardado")}
        />
        <SettingRow
          label="A domicilio"
          description="Tú eliges hasta dónde llegas y cuánto cobras de envío."
          checked={config.deliveryEnabled}
          disabled={disabled}
          onCheckedChange={(next) => saveConfig({ deliveryEnabled: next }, "Guardado")}
        />
        {usesTables ? (
          <SettingRow
            label="Desde su mesa"
            description="Escanean un código QR y piden desde su celular."
            checked={config.qrSelfOrderEnabled}
            disabled={disabled}
            onCheckedChange={(next) => saveConfig({ qrSelfOrderEnabled: next }, "Guardado")}
          />
        ) : null}
      </fieldset>

      {canManage ? (
        <form onSubmit={handleSubmit} noValidate>
          <MoreOptions
            title="Personalizar la página"
            hint="Frase, tiempo de preparación y enlace"
            hasErrors={error !== null}
          >
            <FormField label="Frase de bienvenida" htmlFor="cfg-tagline">
              <Textarea
                id="cfg-tagline"
                rows={2}
                maxLength={160}
                value={tagline}
                onChange={(event) => setTagline(event.target.value)}
                placeholder="Ej. Tacos al pastor hechos al momento"
              />
            </FormField>
            <FormField label="Minutos para preparar un pedido" htmlFor="cfg-prep">
              <Input
                id="cfg-prep"
                inputMode="numeric"
                value={prepMinutes}
                onChange={(event) => setPrepMinutes(event.target.value)}
                className="tabular-nums max-w-32"
              />
            </FormField>
            <FormField
              label="Final del enlace"
              htmlFor="cfg-slug"
              hint="Si lo cambias, el enlace y los códigos QR anteriores dejan de funcionar."
            >
              <Input
                id="cfg-slug"
                value={slug}
                maxLength={80}
                onChange={(event) =>
                  setSlug(event.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-"))
                }
              />
            </FormField>
            <Button type="submit" variant="primary" className="self-start" loading={saving}>
              Guardar
            </Button>
          </MoreOptions>
        </form>
      ) : null}
      <FormError message={error} />

      {canManage && config.id ? (
        <MoreOptions title="Rappi, DiDi y Uber Eats" hint="Datos para conectar tus apps de entrega">
          <ConfigDeliveryAppsPanel config={config} onSecretChanged={onSaved} />
        </MoreOptions>
      ) : null}
    </div>
  );
}
