"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, MoreHorizontal } from "lucide-react";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  cn,
} from "@dolphin/ui";

export interface ScreenAction {
  id: string;
  label: string;
  icon: ReactNode;
  onSelect: () => void;
  /** Pending work shown next to the label. */
  count?: number;
  /** Keeps the action inside "Más opciones" on every screen size. */
  menuOnly?: boolean;
}

interface ScreenHeaderProps {
  title: string;
  /** For screens reached from Ajustes: goes back to it. */
  backHref?: string;
  /** For a view opened from another one of the same screen. */
  onBack?: { label: string; onSelect: () => void };
  /** The only solid button on the screen. */
  primary?: Pick<ScreenAction, "label" | "icon" | "onSelect"> | null;
  actions?: ScreenAction[];
}

/** Title and button that fit whole in one row of a phone, next to "Más opciones". */
const PHONE_ROW_CHARS = 16;

function actionLabel(action: ScreenAction): string {
  return action.count ? `${action.label} (${action.count})` : action.label;
}

/** On a phone that shares the row with other buttons, "Nuevo insumo" shows as "Nuevo". */
function PrimaryLabel({ label, shortOnPhone }: { label: string; shortOnPhone: boolean }) {
  const [first, ...rest] = label.split(" ");
  if (!shortOnPhone || !/^Nuev[oa]$/.test(first ?? "")) return <span>{label}</span>;
  return (
    <span>
      {first}
      <span className="max-sm:sr-only"> {rest.join(" ")}</span>
    </span>
  );
}

/** Shared admin header: short title, secondary actions, and one primary button at the end. */
export function ScreenHeader({ title, backHref, onBack, primary, actions = [] }: ScreenHeaderProps) {
  const inlineActions = actions.filter((action) => !action.menuOnly);
  const hasMenuOnly = inlineActions.length < actions.length;

  return (
    <header className="flex min-h-11 flex-wrap items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-1">
        {backHref ? (
          <Button asChild variant="ghost" size="icon" className="-ml-2">
            <Link href={backHref} aria-label="Volver a Ajustes">
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </Link>
          </Button>
        ) : null}
        {onBack ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="-ml-2"
            aria-label={onBack.label}
            onClick={onBack.onSelect}
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </Button>
        ) : null}
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
          {title}
        </h1>
      </div>
      <div className="flex items-center gap-2">
        {inlineActions.map((action) => (
          <Button
            key={action.id}
            type="button"
            size="sm"
            variant="glass"
            className="hidden lg:inline-flex"
            onClick={action.onSelect}
          >
            {action.icon}
            <span>{actionLabel(action)}</span>
          </Button>
        ))}

        {actions.length > 0 ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant="glass"
                aria-label="Más opciones"
                className={cn(!hasMenuOnly && "lg:hidden")}
              >
                <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {actions.map((action) => (
                <DropdownMenuItem
                  key={action.id}
                  onSelect={action.onSelect}
                  className={cn(!action.menuOnly && "lg:hidden")}
                >
                  {action.icon}
                  <span>{actionLabel(action)}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}

        {primary ? (
          <Button
            type="button"
            size="sm"
            variant="primary"
            className="max-sm:px-3"
            onClick={primary.onSelect}
          >
            {primary.icon}
            <PrimaryLabel
              label={primary.label}
              shortOnPhone={
                (actions.length > 0 || Boolean(backHref || onBack)) &&
                title.length + primary.label.length > PHONE_ROW_CHARS
              }
            />
          </Button>
        ) : null}
      </div>
    </header>
  );
}

/** Returns from an opened record to its list. */
export function BackButton({
  label,
  onClick,
  loading,
}: {
  label: string;
  onClick: () => void;
  loading?: boolean;
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      className="-ml-2 self-start px-3"
      loading={loading}
      onClick={onClick}
    >
      {loading ? null : <ArrowLeft className="h-4 w-4" aria-hidden="true" />}
      <span>{label}</span>
    </Button>
  );
}
