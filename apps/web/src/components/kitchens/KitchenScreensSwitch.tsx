"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@dolphin/ui";
import { setKitchenScreensAction } from "@/actions/kitchens";
import { SettingRow } from "@/components/screen/SettingRow";
import { useActionTransition } from "@/lib/use-action-transition";
import type { KitchenStationItem } from "./types";

/** For restaurants where every kitchen works from its printer. */
export function KitchenScreensSwitch({ stations }: { stations: KitchenStationItem[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useActionTransition();
  const [error, setError] = useState<string | null>(null);
  const usesScreens = stations.some((station) => station.usesScreen);

  function handleChange(next: boolean) {
    setError(null);
    startTransition(async () => {
      const res = await setKitchenScreensAction({ usesScreens: next });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(next ? "Tus cocinas usan pantalla" : "Tus cocinas trabajan solo con impresora");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <SettingRow
        label="Usar pantallas en cocina"
        description={
          usesScreens
            ? "Apágalo si en tu cocina solo trabajan con tickets impresos."
            : "Todo sale impreso. Los pedidos en línea también aparecen en Pantalla de cocina, para avisar al cliente cuando estén listos."
        }
        checked={usesScreens}
        disabled={isPending}
        onCheckedChange={handleChange}
      />
      {error ? (
        <p
          role="alert"
          className="rounded-[var(--radius-control)] border border-[var(--status-danger)] bg-[var(--status-danger-soft)] px-3 py-2 text-sm text-[var(--ink-primary)]"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
