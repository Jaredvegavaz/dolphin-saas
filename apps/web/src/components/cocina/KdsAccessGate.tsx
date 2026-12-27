"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { Button, GlassPanel, PinPad, toast } from "@dolphin/ui";
import { switchOperatorByPinAction } from "@/actions/operator";
import { esMxMessages, POS_ROLE_LABELS } from "@/lib/i18n";

export interface KdsAccessGateProps {
  locationId: string;
  locationName: string;
}

export function KdsAccessGate({
  locationId,
  locationName,
}: KdsAccessGateProps) {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);

  async function handlePinSubmit(submittedPin: string) {
    setError(undefined);
    setLoading(true);
    try {
      const result = await switchOperatorByPinAction({
        pin: submittedPin,
        locationId,
      });

      if (!result.ok) {
        setError(result.error);
        setPin("");
        return;
      }

      if (
        result.operator.posRole !== "KITCHEN" &&
        result.operator.posRole !== "MANAGER"
      ) {
        setError(
          `${result.operator.fullName} (${POS_ROLE_LABELS[result.operator.posRole]}) no trabaja en cocina.`,
        );
        setPin("");
        return;
      }

      toast.success(`Bienvenido a cocina, ${result.operator.fullName}`);
      router.refresh();
    } catch {
      setError("No pudimos validar el PIN. Intenta de nuevo.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <GlassPanel
        plane={2}
        radius="sheet"
        className="flex w-full max-w-md flex-col items-center gap-5 p-6 text-center"
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-[var(--radius-control)] bg-[var(--status-warning-soft)] text-[var(--status-warning)]">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>

        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold text-[var(--ink-primary)]">
            Entra a la cocina
          </h1>
          <p className="text-sm text-[var(--ink-secondary)]">
            {locationName}. Escribe tu PIN de cocina o el de un gerente.
          </p>
        </div>

        <PinPad
          value={pin}
          onValueChange={(next) => {
            setPin(next);
            if (error) setError(undefined);
          }}
          onComplete={handlePinSubmit}
          loading={loading}
          error={error}
          submitLabel={esMxMessages.pinPad.submit}
          clearLabel={esMxMessages.pinPad.clear}
          backspaceLabel={esMxMessages.pinPad.backspace}
        />

        <Button asChild variant="glass" size="sm" className="w-full">
          <Link href="/app">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Volver</span>
          </Link>
        </Button>
      </GlassPanel>
    </div>
  );
}
