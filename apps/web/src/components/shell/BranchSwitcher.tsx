"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Plus } from "lucide-react";
import {
  Button,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  toast,
} from "@dolphin/ui";
import { switchBranchAction } from "@/actions/branch";
import { esMxMessages } from "@/lib/i18n";
import type { LocationSummary } from "@/lib/session";
import { useActionTransition } from "@/lib/use-action-transition";
import { CreateBranchDialog } from "./CreateBranchDialog";

export interface BranchSwitcherProps {
  activeLocation: LocationSummary;
  locations: LocationSummary[];
  canManageBranches: boolean;
  className?: string;
}

export function BranchSwitcher({
  activeLocation,
  locations,
  canManageBranches,
  className,
}: BranchSwitcherProps) {
  const router = useRouter();
  const [isPending, startTransition] = useActionTransition();
  const [createOpen, setCreateOpen] = useState(false);

  function handleSelectBranch(location: LocationSummary) {
    if (location.id === activeLocation.id) {
      return;
    }

    startTransition(async () => {
      const result = await switchBranchAction({ locationId: location.id });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Sucursal activa: ${location.name}`);
      router.refresh();
    });
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="glass"
            size="sm"
            loading={isPending}
            aria-label={esMxMessages.branchSwitcher.switchBranch}
            className={cn("min-w-0 max-w-64 justify-between gap-2 px-3", className)}
          >
            <span className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className={`h-2 w-2 shrink-0 rounded-[var(--radius-pill)] ${
                  activeLocation.isOpen
                    ? "bg-[var(--status-available)]"
                    : "bg-[var(--status-warning)]"
                }`}
              />
              <span className="truncate font-medium">{activeLocation.name}</span>
            </span>
            <ChevronDown
              className="h-4 w-4 shrink-0 text-[var(--ink-muted)]"
              aria-hidden="true"
            />
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="start" className="w-72">
          <DropdownMenuLabel>
            {esMxMessages.branchSwitcher.activeBranch}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />

          {locations.map((loc) => {
            const isCurrent = loc.id === activeLocation.id;
            return (
              <DropdownMenuItem
                key={loc.id}
                onSelect={() => handleSelectBranch(loc)}
                className="justify-between gap-2"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 shrink-0 rounded-[var(--radius-pill)] ${
                      loc.isOpen
                        ? "bg-[var(--status-available)]"
                        : "bg-[var(--status-warning)]"
                    }`}
                  />
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate font-medium">{loc.name}</span>
                    <span className="tabular-nums text-xs text-[var(--ink-secondary)]">
                      {loc.taxZone === "BORDER_8" ? "Frontera 8%" : "IVA 16%"}
                      {loc.postalCode ? ` · CP ${loc.postalCode}` : ""}
                    </span>
                  </div>
                </div>
                {isCurrent ? (
                  <Check
                    className="h-4 w-4 shrink-0 text-[var(--accent-secondary)]"
                    aria-hidden="true"
                  />
                ) : null}
              </DropdownMenuItem>
            );
          })}

          {canManageBranches ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setCreateOpen(true)}>
                <Plus
                  className="h-4 w-4 text-[var(--accent-primary)]"
                  aria-hidden="true"
                />
                <span className="font-medium">
                  {esMxMessages.branchSwitcher.addBranch}
                </span>
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      {canManageBranches ? (
        <CreateBranchDialog open={createOpen} onOpenChange={setCreateOpen} />
      ) : null}
    </>
  );
}
