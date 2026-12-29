"use client";

import { useTransition } from "react";
import { toast } from "@dolphin/ui";
import { reprintShiftZTicketAction } from "@/actions/cash";

/** Sends the report of a closed shift to the printer once more. */
export function useReprintShift() {
  const [isPrinting, startTransition] = useTransition();
  function reprint(sessionId: string) {
    startTransition(async () => {
      const result = await reprintShiftZTicketAction({ sessionId });
      if (result.ok) toast.success("Corte enviado a imprimir");
      else toast.error(result.error);
    });
  }
  return { isPrinting, reprint };
}
