"use client";

import Link from "next/link";
import { LogOut, Moon, Sun, User, type LucideIcon } from "lucide-react";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@dolphin/ui";
import { signOutAction } from "@/actions/auth";
import { useTheme } from "@/components/theme/ThemeProvider";

export interface StationLink {
  href: string;
  label: string;
  icon: LucideIcon;
}

/** Who is on a station (caja, cocina, meseros), with the way out for the next person. */
export function StationMenu({
  personName,
  links = [],
}: {
  personName: string;
  /** Screens this person opens now and then. */
  links?: readonly StationLink[];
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
        {links.map(({ href, label, icon: Icon }) => (
          <DropdownMenuItem key={href} asChild>
            <Link href={href}>
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{label}</span>
            </Link>
          </DropdownMenuItem>
        ))}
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
