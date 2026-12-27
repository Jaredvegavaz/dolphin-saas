"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { DolphinLogo, SpatialCanvas } from "@dolphin/ui";
import type { MemberRole } from "@dolphin/db";
import { PrintBridge } from "@/components/printing/PrintBridge";
import { useTheme } from "@/components/theme/ThemeProvider";
import type { ActiveOperator } from "@/lib/operator-pin";
import type {
  LocationSummary,
  OrganizationSummary,
  SessionUserSummary,
} from "@/lib/session";
import { AccountMenu, type AccountMenuProps } from "./AccountMenu";
import { AppCommandPalette } from "./AppCommandPalette";
import { AppSidebar } from "./AppSidebar";
import { BranchSwitcher, type BranchSwitcherProps } from "./BranchSwitcher";
import { MobileNav } from "./MobileNav";
import { getVisibleAppNavGroups, resolveActiveNavId } from "./nav-items";
import { OperatorPinModal } from "./OperatorPinModal";

export interface AppShellProps {
  organization: OrganizationSummary;
  memberRole: MemberRole;
  canManageBranches: boolean;
  isPlatformAdmin: boolean;
  location: LocationSummary;
  locations: LocationSummary[];
  operator: ActiveOperator | null;
  user: SessionUserSummary;
  children: ReactNode;
}

export function AppShell({
  organization,
  memberRole,
  canManageBranches,
  isPlatformAdmin,
  location,
  locations,
  operator,
  user,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const { theme } = useTheme();
  const [commandOpen, setCommandOpen] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);

  const navGroups = getVisibleAppNavGroups(memberRole);
  const activeNavId = resolveActiveNavId(pathname, navGroups);

  const accountProps: AccountMenuProps = {
    user,
    memberRole,
    operator,
    isPlatformAdmin,
    onSearch: () => setCommandOpen(true),
    onChangeOperator: () => setPinModalOpen(true),
  };
  const branchProps: BranchSwitcherProps = {
    activeLocation: location,
    locations,
    canManageBranches,
  };

  return (
    <SpatialCanvas theme={theme} className="min-h-dvh">
      <div className="flex min-h-dvh w-full">
        <AppSidebar
          organizationName={organization.name}
          groups={navGroups}
          activeId={activeNavId}
          onSearch={() => setCommandOpen(true)}
          branchSwitcher={<BranchSwitcher {...branchProps} className="w-full" />}
          accountMenu={<AccountMenu {...accountProps} />}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex min-h-16 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--glass-plane-2)] px-4 lg:hidden print:hidden">
            <div className="flex min-w-0 items-center gap-2">
              <Link
                href="/app"
                aria-label={`${organization.name}, ir al resumen`}
                className="spatial-focus-ring inline-flex min-h-11 min-w-11 shrink-0 items-center rounded-[var(--radius-control)]"
              >
                <DolphinLogo size="sm" variant="markOnly" />
              </Link>
              <BranchSwitcher {...branchProps} />
            </div>
            <AccountMenu {...accountProps} compact />
          </header>

          <div className="mx-auto flex w-full max-w-[1240px] flex-1 flex-col gap-4 px-4 pt-5 pb-28 sm:px-6 lg:px-8 lg:pt-7 lg:pb-10">
            <PrintBridge className="rounded-[var(--radius-card)]" />
            <main className="min-w-0 flex-1">{children}</main>
          </div>
        </div>
      </div>

      <MobileNav groups={navGroups} activeId={activeNavId} memberRole={memberRole} />

      <AppCommandPalette
        open={commandOpen}
        onOpenChange={setCommandOpen}
        memberRole={memberRole}
        locations={locations}
        activeLocationId={location.id}
        onOpenOperatorModal={() => setPinModalOpen(true)}
      />

      <OperatorPinModal
        open={pinModalOpen}
        onOpenChange={setPinModalOpen}
        locationId={location.id}
        locationName={location.name}
        activeOperator={operator}
      />
    </SpatialCanvas>
  );
}
