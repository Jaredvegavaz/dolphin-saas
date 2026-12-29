"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@dolphin/ui";
import { fetchOpenAccountsAction } from "@/actions/pos-open-accounts";
import { useLiveRefresh } from "@/lib/realtime/use-live-refresh";
import type { OpenAccountDto, PosOrderDetailDto } from "./types";

/** A charge made here is answered before this; what is still open was closed by someone else. */
const CLOSED_ELSEWHERE_MS = 4_000;

/** Keeps the open accounts, and the one on screen, as the rest of the branch leaves them. */
export function useLiveAccounts({
  initialAccounts,
  activeOrder,
  onOrderChanged,
  onOrderClosed,
}: {
  initialAccounts: OpenAccountDto[];
  activeOrder: PosOrderDetailDto | null;
  onOrderChanged: (order: PosOrderDetailDto) => void;
  onOrderClosed: () => void;
}): { accounts: OpenAccountDto[]; refreshAccounts: () => Promise<void> } {
  const [accounts, setAccounts] = useState(initialAccounts);
  const latest = useRef({ activeOrder, onOrderChanged, onOrderClosed });
  useEffect(() => {
    latest.current = { activeOrder, onOrderChanged, onOrderClosed };
  });

  const refreshAccounts = useCallback(async () => {
    const seen = latest.current.activeOrder;
    const { accounts: next, order } = await fetchOpenAccountsAction(seen?.id ?? null);
    setAccounts(next);
    // Something done here in the meantime is newer than this answer.
    if (!seen || latest.current.activeOrder !== seen) return;
    if (order) {
      latest.current.onOrderChanged(order);
      return;
    }
    setTimeout(() => {
      if (latest.current.activeOrder !== seen) return;
      toast.info("Esta cuenta ya se cobró o se canceló en otro equipo");
      latest.current.onOrderClosed();
    }, CLOSED_ELSEWHERE_MS);
  }, []);

  useLiveRefresh("orders", refreshAccounts);
  return { accounts, refreshAccounts };
}
