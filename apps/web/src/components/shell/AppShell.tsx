"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  KeyRound,
  LogOut,
  Moon,
  Search,
  Store,
  Sun,
} from "lucide-react";
import {
  Avatar,
  AvatarFallback,
  Badge,
  Button,
  DolphinLogo,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  GlassPanel,
  SpatialCanvas,
} from "@dolphin/ui";
import type { MemberRole } from "@dolphin/db";
import { signOutAction } from "@/actions/auth";
import { PrintBridge } from "@/components/printing/PrintBridge";
import { useTheme } from "@/components/theme/ThemeProvider";
import {
  esMxMessages,
  getInitials,
  MEMBER_ROLE_LABELS,
  POS_ROLE_LABELS,
} from "@/lib/i18n";
import type { ActiveOperator } from "@/lib/operator-pin";
import type {
  LocationSummary,
  OrganizationSummary,
  SessionUserSummary,
} from "@/lib/session";
import { AppCommandPalette } from "./AppCommandPalette";
import { BranchSwitcher } from "./BranchSwitcher";
import { AppSidebar } from "./AppSidebar";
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
  const { theme, toggleTheme } = useTheme();
  const [commandOpen, setCommandOpen] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);

  const navGroups = getVisibleAppNavGroups(memberRole);
  const activeNavId = resolveActiveNavId(pathname, navGroups);

  return (
    <SpatialCanvas theme={theme} className="min-h-screen px-3 py-3 sm:px-5 sm:py-4">
      <div className="mx-auto flex w-full max-w-[1440px] gap-4 pb-20 lg:pb-4">
        <aside className="hidden shrink-0 lg:block print:hidden">
          <div className="sticky top-4">
            <AppSidebar groups={navGroups} activeId={activeNavId} />
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <GlassPanel
            asChild
            plane={2}
            radius="sheet"
            className="print:hidden"
          >
            <header className="flex items-center justify-between gap-2 px-3 py-2 sm:gap-3 sm:px-4 sm:py-3">
              <div className="flex min-w-0 items-center gap-1 sm:gap-3">
                <Link
                  href="/app"
                  aria-label={`${organization.name}, ir a Inicio`}
                  className="spatial-focus-ring inline-flex min-h-11 min-w-0 shrink-0 items-center gap-2 rounded-[var(--radius-control)] pr-1 sm:shrink"
                >
                  <DolphinLogo size="sm" variant="markOnly" className="lg:hidden" />
                  <span className="hidden truncate text-sm font-semibold tracking-[-0.015em] text-[var(--ink-primary)] sm:inline">
                    {organization.name}
                  </span>
                </Link>

                <BranchSwitcher
                  activeLocation={location}
                  locations={locations}
                  canManageBranches={canManageBranches}
                />
              </div>

              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                <Button
                  type="button"
                  variant="glass"
                  size="sm"
                  onClick={() => setCommandOpen(true)}
                  aria-label={esMxMessages.navigation.openCommandPalette}
                  className="hidden gap-2 px-3 sm:inline-flex"
                >
                  <Search className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline text-xs text-[var(--ink-secondary)]">
                    Buscar...
                  </span>
                  <kbd className="hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--ink-muted)] sm:inline">
                    ⌘K
                  </kbd>
                </Button>

                <Button
                  type="button"
                  variant="glass"
                  size="sm"
                  onClick={() => setPinModalOpen(true)}
                  aria-label={
                    operator ? `Operador: ${operator.fullName}. Cambiar` : "Entrar con PIN"
                  }
                  className="gap-2 px-3"
                >
                  <KeyRound
                    className="h-4 w-4 text-[var(--accent-primary)]"
                    aria-hidden="true"
                  />
                  {operator ? (
                    <span className="flex items-center gap-1.5">
                      <span className="max-w-16 truncate text-xs font-semibold sm:max-w-28">
                        {operator.fullName}
                      </span>
                      <Badge variant="available" size="sm" className="hidden sm:inline-flex">
                        {POS_ROLE_LABELS[operator.posRole]}
                      </Badge>
                    </span>
                  ) : (
                    <span className="hidden text-xs font-medium text-[var(--ink-secondary)] sm:inline">
                      Operador · PIN
                    </span>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="glass"
                  size="icon"
                  className="hidden sm:inline-flex"
                  onClick={toggleTheme}
                  aria-label={esMxMessages.theme.toggle}
                  title={esMxMessages.theme.toggle}
                >
                  {theme === "spatial-dark" ? (
                    <Sun className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Moon className="h-4 w-4" aria-hidden="true" />
                  )}
                </Button>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label="Menú de usuario"
                      className="spatial-focus-ring inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--glass-plane-2)] px-1.5 py-1 shadow-[var(--elevation-1)] sm:px-2 sm:pr-3"
                    >
                      <Avatar size="sm">
                        <AvatarFallback>{getInitials(user.name)}</AvatarFallback>
                      </Avatar>
                      <span className="hidden max-w-28 truncate text-xs font-medium text-[var(--ink-primary)] sm:inline">
                        {user.name}
                      </span>
                    </button>
                  </DropdownMenuTrigger>

                  <DropdownMenuContent align="end" className="w-60">
                    <DropdownMenuLabel className="flex flex-col gap-0.5">
                      <span className="truncate font-semibold text-[var(--ink-primary)]">
                        {user.name}
                      </span>
                      {user.email ? (
                        <span className="truncate text-xs font-normal text-[var(--ink-secondary)]">
                          {user.email}
                        </span>
                      ) : null}
                      <span className="mt-1 inline-flex w-fit">
                        <Badge variant="occupied" size="sm">
                          {MEMBER_ROLE_LABELS[memberRole]}
                        </Badge>
                      </span>
                    </DropdownMenuLabel>

                    <DropdownMenuSeparator />

                    {/* On phones the header has no room for these two buttons. */}
                    <DropdownMenuItem
                      className="sm:hidden"
                      onSelect={() => setCommandOpen(true)}
                    >
                      <Search className="h-4 w-4" aria-hidden="true" />
                      <span>Buscar</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem className="sm:hidden" onSelect={toggleTheme}>
                      {theme === "spatial-dark" ? (
                        <Sun className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Moon className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>{theme === "spatial-dark" ? "Modo claro" : "Modo oscuro"}</span>
                    </DropdownMenuItem>

                    {isPlatformAdmin ? (
                      <DropdownMenuItem asChild>
                        <Link href="/admin/socios">
                          <Store className="h-4 w-4" aria-hidden="true" />
                          <span>Socios Fundadores</span>
                        </Link>
                      </DropdownMenuItem>
                    ) : null}

                    <DropdownMenuItem
                      destructive
                      onSelect={() => {
                        void signOutAction();
                      }}
                    >
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                      <span>{esMxMessages.auth.logout}</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </header>
          </GlassPanel>

          <PrintBridge />

          <main className="min-w-0 flex-1">{children}</main>
        </div>
      </div>

      <MobileNav
        groups={navGroups}
        activeId={activeNavId}
        memberRole={memberRole}
      />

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
