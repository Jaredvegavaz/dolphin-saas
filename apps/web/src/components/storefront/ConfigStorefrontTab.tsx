"use client";

import { upsertStorefrontConfigAction } from "@/actions/storefront-admin-actions";
import { FormError } from "@/components/screen/FormError";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { SettingRow } from "@/components/screen/SettingRow";
import { useSettingsSave } from "@/components/settings/useSettingsSave";
import type { StorefrontConfigUpdateInput } from "@/schemas/storefront";
import { ConfigDeliveryAppsPanel } from "./ConfigDeliveryAppsPanel";
import { StorefrontLinkField } from "./StorefrontLinkField";
import type { AdminStorefrontConfigDto } from "./types";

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
  const isLive = config.id !== null && config.isPublished;
  const disabled = !canManage || saving;

  function saveConfig(change: Partial<StorefrontConfigUpdateInput>, message: string) {
    void save(async () => {
      const result = await upsertStorefrontConfigAction({
        isPublished: config.isPublished,
        pickupEnabled: config.pickupEnabled,
        deliveryEnabled: config.deliveryEnabled,
        qrSelfOrderEnabled: config.qrSelfOrderEnabled,
        ...change,
      });
      if (!result.ok) return result;
      onSaved(result.data.storefront);
      return { ok: true };
    }, message);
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

      <StorefrontLinkField
        config={config}
        isLive={isLive}
        canManage={canManage}
        onSaved={onSaved}
      />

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

      <FormError message={error} />

      {canManage && config.id ? (
        <MoreOptions title="Rappi, DiDi y Uber Eats" hint="Datos para conectar tus apps de entrega">
          <ConfigDeliveryAppsPanel config={config} onSecretChanged={onSaved} />
        </MoreOptions>
      ) : null}
    </div>
  );
}
