"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  KeyRound,
  Moon,
  Sun,
} from "lucide-react";
import {
  CommandPalette,
  toast,
  type CommandPaletteGroup,
} from "@dolphin/ui";
import { switchBranchAction } from "@/actions/branch";
import { useTheme } from "@/components/theme/ThemeProvider";
import { esMxMessages } from "@/lib/i18n";
import type { LocationSummary } from "@/lib/session";
import { useActionTransition } from "@/lib/use-action-transition";
import { getVisibleAppNavItems, type NavAccess } from "./nav-items";

export interface AppCommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  access: NavAccess;
  locations: LocationSummary[];
  activeLocationId: string;
  onOpenOperatorModal: () => void;
}

export function AppCommandPalette({
  open,
  onOpenChange,
  access,
  locations,
  activeLocationId,
  onOpenOperatorModal,
}: AppCommandPaletteProps) {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [, startTransition] = useActionTransition();

  const groups = useMemo<CommandPaletteGroup[]>(() => {
    const screensGroup: CommandPaletteGroup = {
      heading: esMxMessages.commandPalette.groups.navigation,
      items: getVisibleAppNavItems(access).map((item) => {
        const Icon = item.icon;
        return {
          id: `nav-${item.id}`,
          label: item.label,
          keywords: item.keywords,
          icon: <Icon className="h-4 w-4" aria-hidden="true" />,
          onSelect: () => router.push(item.href),
        };
      }),
    };

    const isDark = theme === "spatial-dark";
    const ThemeIcon = isDark ? Sun : Moon;
    const quickActionsGroup: CommandPaletteGroup = {
      heading: esMxMessages.commandPalette.groups.quickActions,
      items: [
        {
          id: "action-pin",
          label: "Entrar con PIN",
          keywords: ["pin", "operador", "bloquear", "cajero", "cambiar de persona"],
          icon: <KeyRound className="h-4 w-4" aria-hidden="true" />,
          onSelect: onOpenOperatorModal,
        },
        {
          id: "action-theme",
          label: isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro",
          keywords: ["tema", "oscuro", "claro", "dark"],
          icon: <ThemeIcon className="h-4 w-4" aria-hidden="true" />,
          onSelect: toggleTheme,
        },
      ],
    };

    const branchesGroup: CommandPaletteGroup = {
      heading: esMxMessages.commandPalette.groups.branches,
      items: locations.map((loc) => ({
        id: `branch-${loc.id}`,
        label:
          loc.id === activeLocationId
            ? `${loc.name} (activa)`
            : `Cambiar a ${loc.name}`,
        keywords: ["sucursal", loc.name, loc.postalCode ?? ""],
        icon: <Building2 className="h-4 w-4" aria-hidden="true" />,
        disabled: loc.id === activeLocationId,
        onSelect: () => {
          startTransition(async () => {
            const res = await switchBranchAction({ locationId: loc.id });
            if (!res.ok) {
              toast.error(res.error);
              return;
            }
            toast.success(`Sucursal activa: ${loc.name}`);
            router.refresh();
          });
        },
      })),
    };

    return [screensGroup, quickActionsGroup, ...(locations.length > 1 ? [branchesGroup] : [])];
  }, [
    access,
    activeLocationId,
    locations,
    onOpenOperatorModal,
    router,
    startTransition,
    theme,
    toggleTheme,
  ]);

  return (
    <CommandPalette
      open={open}
      onOpenChange={onOpenChange}
      shortcut
      placeholder={esMxMessages.commandPalette.placeholder}
      emptyText={esMxMessages.commandPalette.empty}
      groups={groups}
    />
  );
}
