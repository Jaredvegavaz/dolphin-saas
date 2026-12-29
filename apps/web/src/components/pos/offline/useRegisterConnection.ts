"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@dolphin/ui";
import { recordOfflineSaleAction } from "@/actions/pos-offline-sale";
import { checkConnection, useConnection } from "@/lib/connection";
import {
  markOfflineSale,
  readOfflineSales,
  removeOfflineSale,
  useOfflineSales,
  type SavedOfflineSale,
} from "@/lib/offline/register-sales";

const NO_ANSWER_TOAST_ID = "no-connection";

/** Registers on the server what this device charged without internet, one sale at a time. */
async function sendSavedSales(locationId: string): Promise<number> {
  let registered = 0;
  // Read again each time: another sale may be saved while these are being sent.
  const nextSale = () =>
    readOfflineSales().find((sale) => sale.locationId === locationId && !sale.error);
  for (let sale = nextSale(); sale; sale = nextSale()) {
    const res = await recordOfflineSaleAction(sale);
    if (res.ok) {
      removeOfflineSale(sale.id);
      registered += 1;
    } else {
      markOfflineSale(sale.id, res.error);
    }
  }
  return registered;
}

/** Whether the register can talk to Dolphin, and the charges waiting on this device. */
export function useRegisterConnection(
  locationId: string,
  onRegistered: () => void,
): { isOnline: boolean; savedSales: SavedOfflineSale[]; retrySale: (id: string) => void } {
  const isOnline = useConnection();
  const allSales = useOfflineSales();
  const savedSales = allSales.filter((sale) => sale.locationId === locationId);
  const waitingCount = savedSales.filter((sale) => !sale.error).length;
  const sendingRef = useRef(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isOnline || waitingCount === 0 || sendingRef.current) return;
    sendingRef.current = true;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    sendSavedSales(locationId)
      .then((registered) => {
        if (registered === 0) return;
        toast.success(
          registered === 1
            ? "Se registró el cobro guardado sin internet"
            : `Se registraron ${registered} cobros guardados sin internet`,
        );
        onRegistered();
      })
      .catch(async () => {
        // Stays saved. If the server does answer, something else failed: try again in a while.
        if (await checkConnection()) retryTimer = setTimeout(() => setAttempt((n) => n + 1), 30_000);
      })
      .finally(() => {
        sendingRef.current = false;
      });
    return () => {
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [attempt, isOnline, locationId, onRegistered, waitingCount]);

  // A button that needs the server must not look as if nothing had been touched.
  useEffect(() => {
    const handleRejection = () => {
      void checkConnection().then((answers) =>
        toast.error(answers ? "No se pudo hacer. Intenta otra vez" : "Sin internet no se puede", {
          id: NO_ANSWER_TOAST_ID,
        }),
      );
    };
    window.addEventListener("unhandledrejection", handleRejection);
    return () => window.removeEventListener("unhandledrejection", handleRejection);
  }, []);

  const retrySale = useCallback((id: string) => markOfflineSale(id, null), []);
  return { isOnline, savedSales, retrySale };
}
