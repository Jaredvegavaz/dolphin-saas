import type { ReactNode } from "react";
import { MoreOptions } from "@/components/screen/MoreOptions";
import { esMxMessages } from "@/lib/i18n";

/** Replaces the stamping tools while CFDI 4.0 is not available. */
export function CfdiComingSoonPanel({ children }: { children: ReactNode }) {
  const copy = esMxMessages.cfdi.comingSoon;
  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold text-[var(--ink-primary)]">{copy.title}</h2>
        <p className="text-sm text-[var(--ink-secondary)]">{copy.description}</p>
      </div>
      <MoreOptions title={copy.prepareTitle} hint={copy.prepareHint}>
        {children}
      </MoreOptions>
    </div>
  );
}
