"use client";

import { useState } from "react";
import { toast } from "@dolphin/ui";
import { createClientUuid } from "@/lib/client-uuid";
import { saveOfflineSale } from "@/lib/offline/register-sales";
import type { CheckoutAccount, DeviceCharge } from "../checkout-types";
import type { ChosenDish, NewDish } from "../ItemCustomizerSheet";
import { formatMxn } from "../types";
import { sumDeviceDishes, type DeviceDish } from "./OfflineTicketPanel";

const NEW_SALE_TITLE = "Para llevar";

/** An account taken without internet, and the charges that stay on the device. */
export function useDeviceAccount({
  locationId,
  personName,
}: {
  locationId: string;
  personName: string;
}) {
  const [dishes, setDishes] = useState<DeviceDish[]>([]);
  /** Null while nothing is being charged. */
  const [charging, setCharging] = useState<CheckoutAccount | null>(null);

  function addDish(dish: NewDish, chosen: ChosenDish) {
    setDishes((current) => {
      const sameDish = current.find(
        (item) =>
          item.name === chosen.name &&
          item.detail === chosen.detail &&
          item.unitCents === chosen.unitCents,
      );
      if (!sameDish) return [...current, { ...chosen, uuid: createClientUuid(), dish }];
      return current.map((item) =>
        item === sameDish
          ? { ...item, dish: { ...item.dish, qty: item.dish.qty + dish.qty } }
          : item,
      );
    });
  }

  function changeQty(uuid: string, qty: number) {
    setDishes((current) =>
      current.flatMap((item) => {
        if (item.uuid !== uuid) return [item];
        return qty > 0 ? [{ ...item, dish: { ...item.dish, qty } }] : [];
      }),
    );
  }

  /** False when the device could not keep the charge. */
  function saveCharge(account: CheckoutAccount, charge: DeviceCharge): boolean {
    try {
      saveOfflineSale({
        id: createClientUuid(),
        locationId,
        orderId: account.orderId,
        title: account.title,
        personName,
        takenAtIso: new Date().toISOString(),
        billCents: charge.billCents,
        items: account.orderId
          ? []
          : dishes.map(({ dish, uuid }) => ({ ...dish, orderCourseId: null, clientUuid: uuid })),
        payments: charge.payments,
      });
    } catch {
      toast.error("Este equipo no pudo guardar el cobro", {
        description: "Anótalo en papel y regístralo cuando vuelva el internet.",
        duration: 15_000,
      });
      return false;
    }
    if (!account.orderId) setDishes([]);
    toast.success(`Cobro guardado, ${formatMxn(charge.totalCents)}`, {
      description:
        charge.changeCents > 0
          ? `Cambio: ${formatMxn(charge.changeCents)}`
          : "Se registra solo cuando vuelva el internet.",
      duration: 10_000,
      closeButton: true,
    });
    return true;
  }

  return {
    dishes,
    addDish,
    changeQty,
    discard: () => setDishes([]),
    charging,
    chargeAccount: setCharging,
    chargeNewSale: () =>
      setCharging({ orderId: null, title: NEW_SALE_TITLE, pendingCents: sumDeviceDishes(dishes) }),
    stopCharging: () => setCharging(null),
    saveCharge,
  };
}
