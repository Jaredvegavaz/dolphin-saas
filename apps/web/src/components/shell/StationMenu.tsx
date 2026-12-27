"use client";

import Link from "next/link";
import { LayoutDashboard, LogOut, Moon, Sun, User } from "lucide-react";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@dolphin/ui";
import { signOutAction } from "@/actions/auth";
import { useTheme } from "@/components/theme/ThemeProvider";

/** Who is on a station (caja, cocina, meseros), with the way out for the next person. */
export function StationMenu({
  personName,
  canOpenMenu,
}: {
  personName: string;
  canOpenMenu: boolean;
}) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "spatial-dark";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="glass"
          aria-label={`Menú de ${personName}`}
          className="min-w-11 shrink-0 gap-2 px-3"
        >
          <User className="h-5 w-5" aria-hidden="true" />
          <span className="hidden max-w-28 truncate sm:inline">{personName}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        {canOpenMenu ? (
          <DropdownMenuItem asChild>
            <Link href="/app">
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
              <span>Ir a la administración</span>
            </Link>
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
        <DropdownMenuItem destructive onSelect={() => void signOutAction()}>
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Salir, entra otra persona</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
