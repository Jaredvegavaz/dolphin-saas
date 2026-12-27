"use client";

import { useOptimistic, useTransition } from "react";
import Link from "next/link";
import { GlassPanel, Switch, toast } from "@dolphin/ui";
import { setRestaurantFeatureAction } from "@/actions/settings";
import { ScreenHeader } from "@/components/screen/ScreenHeader";
import {
  RESTAURANT_FEATURE_INFO,
  type RestaurantFeature,
  type RestaurantFeatureInfo,
} from "@/lib/restaurant-features";

/** Which parts of Dolphin this restaurant uses. Turning one off only puts it away. */
export function FeatureSettings({
  hiddenFeatures,
}: {
  hiddenFeatures: readonly RestaurantFeature[];
}) {
  return (
    <GlassPanel plane={2} radius="window" className="flex flex-col gap-4 p-4 sm:p-6">
      <ScreenHeader title="Funciones" backHref="/app/configuracion" />
      <p className="max-w-xl text-sm text-[var(--ink-secondary)]">
        Deja a la vista solo lo que usas. Lo que apagues se guarda con todos sus datos y lo puedes
        volver a encender cuando quieras.
      </p>
      <ul className="flex max-w-2xl flex-col divide-y divide-[var(--border-subtle)]">
        {RESTAURANT_FEATURE_INFO.map((info) => (
          <FeatureRow key={info.id} info={info} inUse={!hiddenFeatures.includes(info.id)} />
        ))}
      </ul>
    </GlassPanel>
  );
}

function FeatureRow({ info, inUse }: { info: RestaurantFeatureInfo; inUse: boolean }) {
  const [, startTransition] = useTransition();
  const [shown, setShown] = useOptimistic(inUse);

  function handleChange(next: boolean) {
    startTransition(async () => {
      setShown(next);
      const result = await setRestaurantFeatureAction({ feature: info.id, inUse: next });
      if (!result.ok) toast.error(result.error);
    });
  }

  return (
    <li className="flex items-center gap-4 py-3">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-base font-medium text-[var(--ink-primary)]">{info.title}</span>
        <span className="text-sm text-[var(--ink-secondary)]">{info.description}</span>
        {shown ? (
          <Link
            href={info.href}
            className="spatial-focus-ring inline-flex min-h-11 items-center self-start rounded-[var(--radius-control)] text-sm font-medium text-[var(--accent-primary)]"
          >
            Abrir
            <span className="sr-only"> {info.title}</span>
          </Link>
        ) : null}
      </div>
      <Switch checked={shown} onCheckedChange={handleChange} aria-label={info.title} />
    </li>
  );
}
