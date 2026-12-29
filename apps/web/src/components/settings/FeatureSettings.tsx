"use client";

import { useOptimistic } from "react";
import { GlassPanel, Switch, toast } from "@dolphin/ui";
import { setRestaurantFeatureAction } from "@/actions/settings";
import { ScreenHeader } from "@/components/screen/ScreenHeader";
import {
  RESTAURANT_FEATURE_INFO,
  type RestaurantFeature,
  type RestaurantFeatureInfo,
} from "@/lib/restaurant-features";
import { useActionTransition } from "@/lib/use-action-transition";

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
  const [, startTransition] = useActionTransition();
  const [shown, setShown] = useOptimistic(inUse);

  function handleChange(next: boolean) {
    startTransition(async () => {
      setShown(next);
      const result = await setRestaurantFeatureAction({ feature: info.id, inUse: next });
      if (!result.ok) toast.error(result.error);
      else if (next) toast.success(`Listo, está ${info.place}`);
    });
  }

  return (
    <li>
      <label className="flex min-h-14 cursor-pointer items-center gap-4 py-3">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-base font-medium text-[var(--ink-primary)]">{info.title}</span>
          <span className="text-sm text-[var(--ink-secondary)]">{info.description}</span>
        </span>
        <Switch checked={shown} onCheckedChange={handleChange} aria-label={info.title} />
      </label>
    </li>
  );
}
