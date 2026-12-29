"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { DolphinLogo, SpatialCanvas } from "@dolphin/ui";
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
import {
  canUseBackOffice,
  getMainMenu,
  resolveActiveNavId,
  type NavAccess,
} from "./nav-items";
import { OperatorPinModal } from "./OperatorPinModal";
import { RegisterBar } from "./RegisterBar";

const REGISTER_SCREENS = ["/app/pedidos", "/app/mesas", "/app/caja"];

export interface AppShellProps {
  organization: OrganizationSummary;
  access: NavAccess;
  /** This computer is the register: its screens keep the register tabs, whoever is signed in. */
  isRegisterDevice: boolean;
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
  access,
  isRegisterDevice,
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

  const showsRegisterTabs =
    !canUseBackOffice(access.memberRole) ||
    (isRegisterDevice && REGISTER_SCREENS.some((screen) => pathname.startsWith(screen)));
  if (showsRegisterTabs) {
    return (
      <SpatialCanvas theme={theme} className="flex min-h-dvh flex-col">
        <RegisterBar
          access={access}
          locationName={location.name}
          personName={operator?.fullName ?? user.name}
        />
        <div className="mx-auto flex w-full max-w-[1240px] flex-1 flex-col gap-4 px-4 py-5 sm:px-6 lg:px-8">
          <PrintBridge className="rounded-[var(--radius-card)]" />
          <main className="min-w-0 flex-1">{children}</main>
        </div>
      </SpatialCanvas>
    );
  }

  const menu = getMainMenu(access);
  const activeNavId = resolveActiveNavId(pathname);

  const accountProps: AccountMenuProps = {
    user,
    memberRole: access.memberRole,
    workScreens: menu.workScreens,
    operator,
    isPlatformAdmin,
    onSearch: () => setCommandOpen(true),
    onChangeOperator: () => setPinModalOpen(true),
  };
  // With one branch there is nothing to switch; a new one is added from Ajustes.
  const hasBranches = locations.length > 1;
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
          menu={menu}
          activeId={activeNavId}
          onSearch={() => setCommandOpen(true)}
          branchSwitcher={hasBranches ? <BranchSwitcher {...branchProps} className="w-full" /> : null}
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
              {hasBranches ? (
                <BranchSwitcher {...branchProps} />
              ) : (
                <span className="truncate text-base font-semibold text-[var(--ink-primary)]">
                  {organization.name}
                </span>
              )}
            </div>
            <AccountMenu {...accountProps} compact />
          </header>

          <div className="mx-auto flex w-full max-w-[1240px] flex-1 flex-col gap-4 px-4 pt-5 pb-28 sm:px-6 lg:px-8 lg:pt-7 lg:pb-10">
            <PrintBridge className="rounded-[var(--radius-card)]" />
            <main className="min-w-0 flex-1">{children}</main>
          </div>
        </div>
      </div>

      <MobileNav access={access} activeId={activeNavId} />

      <AppCommandPalette
        open={commandOpen}
        onOpenChange={setCommandOpen}
        access={access}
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
