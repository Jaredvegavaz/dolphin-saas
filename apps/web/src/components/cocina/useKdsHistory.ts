"use client";

import { useCallback, useState } from "react";
import { toast } from "@dolphin/ui";
import { getKdsHistoryAction } from "@/actions/kds-feed";
import type { KdsHistoryEventDto } from "./types";

export function useKdsHistory() {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyEvents, setHistoryEvents] = useState<KdsHistoryEventDto[]>([]);

  const handleOpenHistory = useCallback(async () => {
    setHistoryOpen(true);
    setHistoryLoading(true);
    try {
      const res = await getKdsHistoryAction({ hoursBack: 24, limit: 100 });
      if (res.ok) {
        setHistoryEvents(res.data.events);
      } else {
        toast.error(res.error);
      }
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  return { historyOpen, setHistoryOpen, historyLoading, historyEvents, handleOpenHistory };
}
