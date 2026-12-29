"use client";

import Link from "next/link";
import { ChevronsUpDown, KeyRound, LogOut, Moon, Search, Store, Sun } from "lucide-react";
import {
  Avatar,
  AvatarFallback,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@dolphin/ui";
import type { MemberRole } from "@dolphin/db";
import { signOutAction } from "@/actions/auth";
import { useTheme } from "@/components/theme/ThemeProvider";
import { esMxMessages, getInitials, MEMBER_ROLE_LABELS, POS_ROLE_LABELS } from "@/lib/i18n";
import type { ActiveOperator } from "@/lib/operator-pin";
import type { SessionUserSummary } from "@/lib/session";
import type { AppNavItemConfig } from "./nav-items";

export interface AccountMenuProps {
  user: SessionUserSummary;
  memberRole: MemberRole;
  operator: ActiveOperator | null;
  isPlatformAdmin: boolean;
  /** Waiters' and kitchen screens, for whoever wants a look at them. */
  workScreens: readonly AppNavItemConfig[];
  /** Phones only have room for the initials. */
  compact?: boolean;
  onSearch: () => void;
  onChangeOperator: () => void;
}

/** Who is using this device. A person who entered with a PIN takes the place of the account. */
export function AccountMenu({
  user,
  memberRole,
  operator,
  isPlatformAdmin,
  workScreens,
  compact = false,
  onSearch,
  onChangeOperator,
}: AccountMenuProps) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "spatial-dark";
  const name = operator?.fullName ?? user.name;
  // Owners also have a PIN, as managers. On their own account they are still the owner.
  const isAccountHolder = !operator || operator.userId === user.id;
  const role = isAccountHolder ? MEMBER_ROLE_LABELS[memberRole] : POS_ROLE_LABELS[operator.posRole];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Menú de usuario, ${name}`}
          className={cn(
            "spatial-focus-ring spatial-hover-surface flex min-h-11 cursor-pointer items-center gap-3 rounded-[var(--radius-control)] text-left",
            compact ? "min-w-11 justify-center" : "w-full px-2 py-1.5",
          )}
        >
          <Avatar size="sm">
            <AvatarFallback>{getInitials(name)}</AvatarFallback>
          </Avatar>
          {compact ? null : (
            <>
              <span className="flex min-w-0 flex-1 flex-col leading-tight">
                <span className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                  {name}
                </span>
                <span className="truncate text-xs text-[var(--ink-muted)]">{role}</span>
              </span>
              <ChevronsUpDown
                className="h-4 w-4 shrink-0 text-[var(--ink-muted)]"
                aria-hidden="true"
              />
            </>
          )}
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align={compact ? "end" : "start"} className="w-64">
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="truncate font-semibold text-[var(--ink-primary)]">{name}</span>
          <span className="truncate text-xs font-normal text-[var(--ink-muted)]">
            {operator ? `${role}, entró con PIN` : (user.email ?? role)}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {workScreens.map(({ id, href, label, icon: Icon }) => (
          <DropdownMenuItem key={id} asChild>
            <Link href={href}>
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{label}</span>
            </Link>
          </DropdownMenuItem>
        ))}
        {workScreens.length > 0 ? <DropdownMenuSeparator /> : null}
        <DropdownMenuItem onSelect={onChangeOperator}>
          <KeyRound className="h-4 w-4" aria-hidden="true" />
          <span>{operator ? "Cambiar de persona" : "Entrar con PIN"}</span>
        </DropdownMenuItem>
        {compact ? (
          <DropdownMenuItem onSelect={onSearch}>
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>Buscar</span>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem onSelect={toggleTheme}>
          {isDark ? (
            <Sun className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{isDark ? "Modo claro" : "Modo oscuro"}</span>
        </DropdownMenuItem>
        {isPlatformAdmin ? (
          <DropdownMenuItem asChild>
            <Link href="/admin/socios">
              <Store className="h-4 w-4" aria-hidden="true" />
              <span>Socios Fundadores</span>
            </Link>
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem destructive onSelect={() => void signOutAction()}>
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>{esMxMessages.auth.logout}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
