import { FileText } from "lucide-react";
import { EmptyState, GlassPanel, StatusPill } from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";

/** Replaces the stamping tools while CFDI 4.0 is not available. */
export function CfdiComingSoonPanel() {
  const copy = esMxMessages.cfdi.comingSoon;
  return (
    <GlassPanel plane={1} radius="card" className="flex flex-col gap-3 p-4 sm:p-5">
      <StatusPill variant="warning" size="sm" className="w-fit">
        {copy.badge}
      </StatusPill>
      <EmptyState
        icon={<FileText className="h-6 w-6" />}
        title={copy.title}
        description={copy.description}
      />
    </GlassPanel>
  );
}
