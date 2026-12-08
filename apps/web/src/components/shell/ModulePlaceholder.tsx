import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Badge, Button, EmptyState, GlassPanel } from "@dolphin/ui";

export interface ModulePlaceholderProps {
  title: string;
  description: string;
  phaseBadge: string;
  icon: ReactNode;
  branchName: string;
}

export function ModulePlaceholder({
  title,
  description,
  phaseBadge,
  icon,
  branchName,
}: ModulePlaceholderProps) {
  return (
    <GlassPanel
      plane={2}
      radius="window"
      className="flex flex-col gap-6 p-5 sm:p-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
            {title}
          </h1>
          <Badge variant="occupied" size="md">
            {phaseBadge}
          </Badge>
        </div>
        <span className="text-xs font-medium text-[var(--ink-secondary)]">
          Sucursal activa: {branchName}
        </span>
      </div>

      <EmptyState
        icon={icon}
        title={title}
        description={description}
        action={
          <Button asChild variant="glass" size="md">
            <Link href="/app">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Volver al resumen</span>
            </Link>
          </Button>
        }
      />
    </GlassPanel>
  );
}
