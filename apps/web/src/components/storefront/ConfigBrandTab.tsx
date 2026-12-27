"use client";

import { useState, type FormEvent } from "react";
import { Check } from "lucide-react";
import { Button, FormField, GlassPanel, Input, Textarea } from "@dolphin/ui";
import { updateStorefrontBrandAction } from "@/actions/storefront-brand-actions";
import { ImageField } from "@/components/media/ImageField";
import { FormError } from "@/components/screen/FormError";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { useSettingsSave } from "@/components/settings/useSettingsSave";
import { BRAND_COLORS } from "@/lib/storefront/brand";
import { StorefrontContact, StorefrontIdentity } from "./StorefrontIdentity";
import type { AdminStorefrontConfigDto, AdminStorefrontWorkspaceBootstrapDto } from "./types";

function toDraft(config: AdminStorefrontConfigDto) {
  return {
    displayName: config.displayName ?? "",
    tagline: config.tagline ?? "",
    announcement: config.announcement ?? "",
    hoursText: config.hoursText ?? "",
    instagram: config.instagram ?? "",
    facebook: config.facebook ?? "",
    whatsapp: config.whatsapp ?? "",
    prepMinutes: String(config.prepTimeMinutesDefault),
    brandColor: config.brandColor,
    logoUrl: config.logoUrl,
    coverUrl: config.coverUrl,
  };
}

type Draft = ReturnType<typeof toDraft>;

/** How the page looks, with the result in view while it changes. */
export function ConfigBrandTab({
  config,
  restaurantName,
  branch,
  onSaved,
}: {
  config: AdminStorefrontConfigDto;
  restaurantName: string;
  branch: AdminStorefrontWorkspaceBootstrapDto["activeLocation"];
  onSaved: (next: AdminStorefrontConfigDto) => void;
}) {
  const { saving, error, save } = useSettingsSave();
  const [draft, setDraft] = useState(() => toDraft(config));

  function update<K extends keyof Draft>(field: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const { prepMinutes, ...brand } = draft;
    void save(async () => {
      const result = await updateStorefrontBrandAction({
        ...brand,
        prepTimeMinutesDefault: Number.parseInt(prepMinutes, 10),
      });
      if (!result.ok) return result;
      onSaved(result.data.storefront);
      setDraft(toDraft(result.data.storefront));
      return { ok: true };
    }, "Tu página quedó guardada");
  }

  const preview = {
    ...draft,
    organizationName: draft.displayName.trim() || restaurantName,
    branchName: branch.name,
    tagline: draft.tagline.trim() || null,
    announcement: draft.announcement.trim() || null,
    hoursText: draft.hoursText.trim() || null,
    instagram: draft.instagram.trim() || null,
    facebook: draft.facebook.trim() || null,
    whatsapp: draft.whatsapp.trim() || null,
    address: branch.address,
    phone: branch.phone,
    isOpen: branch.isOpen,
    prepTimeMinutesDefault: Number.parseInt(draft.prepMinutes, 10) || config.prepTimeMinutesDefault,
  };

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <figure className="flex min-w-0 flex-col gap-2 lg:sticky lg:top-4 lg:order-2">
        <figcaption className="text-sm font-medium text-[var(--ink-primary)]">
          Así la ven tus clientes
        </figcaption>
        {/* Only a sample: its links and headings must not get in the way of the form. */}
        <div data-brand={draft.brandColor} inert>
          <GlassPanel plane={2} radius="window">
            <StorefrontIdentity storefront={preview} />
            <StorefrontContact storefront={preview} />
          </GlassPanel>
        </div>
      </figure>

      <form onSubmit={handleSubmit} noValidate className="flex min-w-0 flex-col gap-5">
        <ImageField
          label="Foto de portada"
          hint="Una foto horizontal de tu comida o de tu local."
          shape="cover"
          value={draft.coverUrl}
          disabled={saving}
          onChange={(url) => update("coverUrl", url)}
        />
        <ImageField
          label="Logo"
          shape="logo"
          value={draft.logoUrl}
          disabled={saving}
          onChange={(url) => update("logoUrl", url)}
        />

        <fieldset disabled={saving}>
          <legend className="mb-2 text-sm font-medium text-[var(--ink-primary)]">Color</legend>
          <div className="flex flex-wrap gap-2">
            {BRAND_COLORS.map((color) => (
              <label
                key={color.id}
                data-brand={color.id}
                title={color.label}
                className="grid h-11 w-11 cursor-pointer place-items-center rounded-full bg-[var(--accent-primary)] text-[var(--accent-primary-foreground)] has-checked:outline-2 has-checked:outline-offset-2 has-checked:outline-[var(--accent-primary)] has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-[var(--ink-primary)]"
              >
                <input
                  type="radio"
                  name="brand-color"
                  value={color.id}
                  checked={draft.brandColor === color.id}
                  onChange={() => update("brandColor", color.id)}
                  aria-label={color.label}
                  className="sr-only"
                />
                {draft.brandColor === color.id ? (
                  <Check className="h-5 w-5" aria-hidden="true" />
                ) : null}
              </label>
            ))}
          </div>
        </fieldset>

        <FormField label="Nombre que ven tus clientes" htmlFor="brand-name">
          <Input
            id="brand-name"
            value={draft.displayName}
            maxLength={60}
            placeholder={restaurantName}
            onChange={(event) => update("displayName", event.target.value)}
          />
        </FormField>
        <FormField label="Frase de bienvenida" htmlFor="brand-tagline">
          <Textarea
            id="brand-tagline"
            rows={2}
            maxLength={160}
            value={draft.tagline}
            placeholder="Ej. Tacos al pastor hechos al momento"
            onChange={(event) => update("tagline", event.target.value)}
          />
        </FormField>
        <FormField
          label="Aviso"
          htmlFor="brand-announcement"
          hint="Sale resaltado arriba del menú. Bórralo cuando ya no aplique."
        >
          <Input
            id="brand-announcement"
            value={draft.announcement}
            maxLength={140}
            placeholder="Ej. Hoy 2x1 en tacos al pastor"
            onChange={(event) => update("announcement", event.target.value)}
          />
        </FormField>

        <MoreOptions
          title="Horario y contacto"
          hint="Horario, WhatsApp, Instagram y tiempo de preparación"
        >
          <FormField label="Horario" htmlFor="brand-hours">
            <Input
              id="brand-hours"
              value={draft.hoursText}
              maxLength={160}
              placeholder="Ej. Martes a domingo, 1 a 10 pm"
              onChange={(event) => update("hoursText", event.target.value)}
            />
          </FormField>
          <FormField label="WhatsApp" htmlFor="brand-whatsapp">
            <Input
              id="brand-whatsapp"
              type="tel"
              value={draft.whatsapp}
              maxLength={20}
              placeholder="10 números"
              onChange={(event) => update("whatsapp", event.target.value)}
            />
          </FormField>
          <FormField label="Instagram" htmlFor="brand-instagram">
            <Input
              id="brand-instagram"
              value={draft.instagram}
              maxLength={160}
              autoCapitalize="none"
              placeholder="@turestaurante"
              onChange={(event) => update("instagram", event.target.value)}
            />
          </FormField>
          <FormField label="Facebook" htmlFor="brand-facebook">
            <Input
              id="brand-facebook"
              value={draft.facebook}
              maxLength={160}
              autoCapitalize="none"
              placeholder="Nombre de tu página o su enlace"
              onChange={(event) => update("facebook", event.target.value)}
            />
          </FormField>
          <FormField label="Minutos para preparar un pedido" htmlFor="brand-prep">
            <Input
              id="brand-prep"
              inputMode="numeric"
              value={draft.prepMinutes}
              className="tabular-nums max-w-32"
              onChange={(event) => update("prepMinutes", event.target.value)}
            />
          </FormField>
        </MoreOptions>

        <FormError message={error} />
        <Button type="submit" variant="primary" loading={saving} className="self-start max-sm:w-full">
          Guardar
        </Button>
      </form>
    </div>
  );
}
