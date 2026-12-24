import Link from "next/link";
import { DolphinLogo, GlassPanel, SpatialCanvas, StatusPill } from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";

/** Public notice shown at `/factura` while CFDI 4.0 is not available. */
export function SelfInvoiceComingSoon() {
  const copy = esMxMessages.selfInvoice.comingSoon;
  return (
    <SpatialCanvas as="main" className="flex min-h-dvh items-center justify-center px-4 py-10">
      <GlassPanel
        plane={2}
        radius="window"
        className="flex w-full max-w-lg flex-col items-start gap-4 p-6 sm:p-8"
      >
        <Link
          href="/"
          aria-label="Ir al inicio de dolphin"
          className="spatial-focus-ring inline-flex min-h-11 items-center rounded-[var(--radius-control)]"
        >
          <DolphinLogo size="md" />
        </Link>
        <StatusPill variant="warning" size="sm">
          {copy.badge}
        </StatusPill>
        <h1 className="text-2xl font-medium tracking-tight text-[var(--ink-primary)]">
          {copy.title}
        </h1>
        <p className="text-base leading-relaxed text-[var(--ink-secondary)]">
          {copy.description}
        </p>
      </GlassPanel>
    </SpatialCanvas>
  );
}
