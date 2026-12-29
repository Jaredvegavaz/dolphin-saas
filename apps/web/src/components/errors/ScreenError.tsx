"use client";

import { startTransition, useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { RotateCw, WifiOff } from "lucide-react";
import { Button, cn } from "@dolphin/ui";
import { checkConnection, useConnection } from "@/lib/connection";

/** A kitchen screen on the wall has nobody to press the button. */
const RETRY_MS = 20_000;

/** What people see when a screen cannot load. It tries again by itself. */
export function ScreenError({ reset, className }: { reset: () => void; className?: string }) {
  const router = useRouter();
  const isOnline = useConnection();
  const wasOffline = useRef(false);

  const retry = useCallback(() => {
    startTransition(() => {
      router.refresh();
      reset();
    });
  }, [reset, router]);

  useEffect(() => {
    void checkConnection();
    const timer = setInterval(() => {
      void checkConnection().then((answers) => {
        if (answers) retry();
      });
    }, RETRY_MS);
    return () => clearInterval(timer);
  }, [retry]);

  useEffect(() => {
    if (!isOnline) wasOffline.current = true;
    else if (wasOffline.current) retry();
  }, [isOnline, retry]);

  const Icon = isOnline ? RotateCw : WifiOff;
  return (
    <section
      role="alert"
      className={cn("flex flex-col items-center justify-center gap-3 px-6 py-16 text-center", className)}
    >
      <Icon className="h-8 w-8 text-[var(--ink-muted)]" strokeWidth={1.5} aria-hidden="true" />
      <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
        {isOnline ? "Esta pantalla no cargó" : "Se fue el internet"}
      </h1>
      <p className="max-w-sm text-base text-[var(--ink-secondary)]">
        {isOnline
          ? "Dolphin lo intenta otra vez cada pocos segundos."
          : "La pantalla vuelve sola en cuanto regrese la conexión."}{" "}
        Si estabas guardando algo, revisa si quedó antes de repetirlo.
      </p>
      <Button type="button" variant="primary" size="lg" className="mt-3" onClick={retry}>
        Intentar ahora
      </Button>
    </section>
  );
}
