"use client";

import { useCallback, useEffect, useRef } from "react";
import type { PrinterDriverType, PrinterPaperSize } from "@dolphin/db";
import { useLiveRefresh } from "@/lib/realtime/use-live-refresh";
import { dispatchPrintJobLocally } from "./browser-bridge";
import { usePrintDevice } from "./print-device";

interface ClaimedJob {
  id: string;
  printerId: string | null;
  printerDriverType: PrinterDriverType;
  printerPaperSize: PrinterPaperSize;
  payloadText: string;
  escposBase64: string | null;
}

function postJson(url: string, body: object): Promise<Response> {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function printJob(job: ClaimedJob, deviceId: string): Promise<void> {
  let result: { status: "PRINTED" } | { status: "FAILED"; errorMessage: string };
  try {
    await dispatchPrintJobLocally({
      printerId: job.printerId,
      driverType: job.printerDriverType,
      paperSize: job.printerPaperSize,
      payloadText: job.payloadText,
      escposBase64: job.escposBase64,
    });
    result = { status: "PRINTED" };
  } catch (error) {
    const message = error instanceof Error ? error.message : "No pudimos imprimir el ticket";
    result = { status: "FAILED", errorMessage: message.slice(0, 480) };
  }
  await postJson(`/api/print/jobs/${job.id}/ack`, { ...result, deviceId });
}

/** While any Dolphin screen is open, prints the tickets of the printers connected to this device. */
export function usePrintBridge(onCycle?: () => void): void {
  const { deviceId, printerIds } = usePrintDevice();
  const busyRef = useRef(false);
  const onCycleRef = useRef(onCycle);
  const enabled = printerIds.length > 0;

  useEffect(() => {
    onCycleRef.current = onCycle;
  }, [onCycle]);

  const printPending = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      const response = await postJson("/api/print/jobs/claim", { deviceId, printerIds, limit: 5 });
      if (!response.ok) return;
      const { jobs = [] } = (await response.json()) as { jobs?: ClaimedJob[] };
      for (const job of jobs) await printJob(job, deviceId);
      if (jobs.length > 0) onCycleRef.current?.();
    } catch {
      // Without internet the tickets stay in the list and are printed on reconnecting.
    } finally {
      busyRef.current = false;
    }
  }, [deviceId, printerIds]);

  useLiveRefresh("print", printPending, { enabled, keepInBackground: true });
}
