"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChefHat,
  Clock,
  ConciergeBell,
  CreditCard,
  KeyRound,
  LayoutDashboard,
  LogOut,
  MonitorSmartphone,
  Moon,
  Package,
  Printer,
  Search,
  Settings,
  Sun,
  Truck,
  UserCheck,
  Users,
  UtensilsCrossed,
  Wallet,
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
  FloatingDock,
  GlassPanel,
  SpatialCanvas,
  type FloatingDockItem,
} from "@dolphin/ui";
import type { MemberRole } from "@dolphin/db";
import { signOutAction } from "@/actions/auth";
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
import {
  getVisibleAppNavItems,
  resolveActiveNavId,
  type AppNavIconKey,
} from "./nav-items";
import { OperatorPinModal } from "./OperatorPinModal";

export interface AppShellProps {
  organization: OrganizationSummary;
  memberRole: MemberRole;
  canManageBranches: boolean;
  location: LocationSummary;
  locations: LocationSummary[];
  operator: ActiveOperator | null;
  user: SessionUserSummary;
  children: ReactNode;
}

function renderNavIcon(key: AppNavIconKey) {
  switch (key) {
    case "dashboard":
      return <LayoutDashboard className="h-5 w-5" aria-hidden="true" />;
    case "pos":
      return <MonitorSmartphone className="h-5 w-5" aria-hidden="true" />;
    case "kds":
      return <ChefHat className="h-5 w-5" aria-hidden="true" />;
    case "waiter":
      return <ConciergeBell className="h-5 w-5" aria-hidden="true" />;
    case "tables":
      return <UtensilsCrossed className="h-5 w-5" aria-hidden="true" />;
    case "orders":
      return <ChefHat className="h-5 w-5" aria-hidden="true" />;
    case "menu":
      return <UtensilsCrossed className="h-5 w-5" aria-hidden="true" />;
    case "cash":
      return <Wallet className="h-5 w-5" aria-hidden="true" />;
    case "inventory":
      return <Package className="h-5 w-5" aria-hidden="true" />;
    case "purchasing":
      return <Truck className="h-5 w-5" aria-hidden="true" />;
    case "customers":
      return <UserCheck className="h-5 w-5" aria-hidden="true" />;
    case "finance":
      return <CreditCard className="h-5 w-5" aria-hidden="true" />;
    case "printers":
      return <Printer className="h-5 w-5" aria-hidden="true" />;
    case "staff":
      return <Users className="h-5 w-5" aria-hidden="true" />;
    case "hr":
      return <Clock className="h-5 w-5" aria-hidden="true" />;
    case "settings":
      return <Settings className="h-5 w-5" aria-hidden="true" />;
  }
}

export function AppShell({
  organization,
  memberRole,
  canManageBranches,
  location,
  locations,
  operator,
  user,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [commandOpen, setCommandOpen] = useState(false);
  const [pinModalOpen, setPinModalOpen] = useState(false);

  const activeNavId = resolveActiveNavId(pathname);
  const visibleNavItems = getVisibleAppNavItems(memberRole);

  const dockItems: FloatingDockItem[] = visibleNavItems.map((item) => ({
    id: item.id,
    label: item.label,
    icon: renderNavIcon(item.id),
    onSelect: () => router.push(item.href),
  }));

  return (
    <SpatialCanvas theme={theme} className="min-h-screen px-3 py-3 sm:px-5 sm:py-4">
      <div className="mx-auto flex w-full max-w-[1440px] gap-4 pb-20 md:pb-4">
        <aside className="hidden shrink-0 md:block">
          <div className="sticky top-4">
            <FloatingDock
              items={dockItems}
              activeId={activeNavId}
              header={
                <Link
                  href="/app"
                  aria-label="Inicio"
                  className="spatial-focus-ring rounded-[var(--radius-card)] p-1"
                >
                  <DolphinLogo variant="markOnly" size="sm" />
                </Link>
              }
            />
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <GlassPanel
            asChild
            plane={2}
            radius="sheet"
          >
            <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="flex min-w-0 flex-wrap items-center gap-3">
                <Link
                  href="/app"
                  className="spatial-focus-ring inline-flex items-center gap-2 rounded-[var(--radius-control)] pr-1"
                >
                  <DolphinLogo size="sm" className="md:hidden" />
                  <span className="truncate text-sm font-semibold tracking-[-0.015em] text-[var(--ink-primary)]">
                    {organization.name}
                  </span>
                </Link>

                <BranchSwitcher
                  activeLocation={location}
                  locations={locations}
                  canManageBranches={canManageBranches}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="glass"
                  size="sm"
                  onClick={() => setCommandOpen(true)}
                  aria-label={esMxMessages.navigation.openCommandPalette}
                  className="gap-2 px-3"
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
                  className="gap-2 px-3"
                >
                  <KeyRound
                    className="h-4 w-4 text-[var(--accent-primary)]"
                    aria-hidden="true"
                  />
                  {operator ? (
                    <span className="flex items-center gap-1.5">
                      <span className="max-w-28 truncate text-xs font-semibold">
                        {operator.fullName}
                      </span>
                      <Badge variant="available" size="sm">
                        {POS_ROLE_LABELS[operator.posRole]}
                      </Badge>
                    </span>
                  ) : (
                    <span className="text-xs font-medium text-[var(--ink-secondary)]">
                      Operador · PIN
                    </span>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="glass"
                  size="icon"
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
                      className="spatial-focus-ring inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--glass-plane-2)] px-2 py-1 pr-3 shadow-[var(--elevation-1)]"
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

          <main className="min-w-0 flex-1">{children}</main>
        </div>
      </div>

      <nav
        aria-label="Navegación móvil"
        className="fixed inset-x-3 bottom-3 z-40 md:hidden"
      >
        <GlassPanel
          plane={3}
          radius="pill"
          className="flex items-center justify-around gap-1 overflow-x-auto px-2 py-1.5"
        >
          {visibleNavItems.slice(0, 5).map((item) => {
            const active = item.id === activeNavId;
            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`spatial-focus-ring flex min-h-11 min-w-12 flex-col items-center justify-center gap-0.5 rounded-[var(--radius-pill)] px-2 text-[10px] font-medium ${
                  active
                    ? "bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)] font-semibold"
                    : "text-[var(--ink-secondary)]"
                }`}
              >
                {renderNavIcon(item.id)}
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </GlassPanel>
      </nav>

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
