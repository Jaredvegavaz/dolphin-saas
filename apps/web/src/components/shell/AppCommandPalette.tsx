"use client";

import { useMemo, useTransition } from "react";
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
import type { MemberRole } from "@dolphin/db";
import { switchBranchAction } from "@/actions/branch";
import { useTheme } from "@/components/theme/ThemeProvider";
import { esMxMessages } from "@/lib/i18n";
import type { LocationSummary } from "@/lib/session";
import {
  APP_HOME_NAV_ITEM,
  getVisibleAppNavGroups,
  getVisibleAppNavItems,
  type AppNavItemConfig,
} from "./nav-items";

export interface AppCommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  memberRole: MemberRole;
  locations: LocationSummary[];
  activeLocationId: string;
  onOpenOperatorModal: () => void;
}

export function AppCommandPalette({
  open,
  onOpenChange,
  memberRole,
  locations,
  activeLocationId,
  onOpenOperatorModal,
}: AppCommandPaletteProps) {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [, startTransition] = useTransition();

  const groups = useMemo<CommandPaletteGroup[]>(() => {
    const toPaletteItem = (item: AppNavItemConfig) => {
      const Icon = item.icon;
      return {
        id: `nav-${item.id}`,
        label: item.label,
        keywords: item.keywords,
        icon: <Icon className="h-4 w-4" aria-hidden="true" />,
        onSelect: () => router.push(item.href),
      };
    };
    const homeItems = getVisibleAppNavItems(memberRole).filter(
      (item) => item.id === APP_HOME_NAV_ITEM.id,
    );
    const navigationGroups: CommandPaletteGroup[] = getVisibleAppNavGroups(
      memberRole,
    ).map((group, index) => ({
      heading: group.label,
      items: [...(index === 0 ? homeItems : []), ...group.items].map(
        toPaletteItem,
      ),
    }));

    const quickActionsGroup: CommandPaletteGroup = {
      heading: esMxMessages.commandPalette.groups.quickActions,
      items: [
        {
          id: "action-pin",
          label: "Cambiar operador / Bloquear con PIN",
          keywords: ["pin", "operador", "bloquear", "cajero"],
          icon: <KeyRound className="h-4 w-4" aria-hidden="true" />,
          shortcut: "PIN",
          onSelect: onOpenOperatorModal,
        },
        {
          id: "action-theme",
          label:
            theme === "spatial-dark"
              ? "Cambiar a modo claro (Spatial Reef)"
              : "Cambiar a modo oscuro (Spatial Dark)",
          keywords: ["tema", "oscuro", "claro", "kds", "dark"],
          icon:
            theme === "spatial-dark" ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            ),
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

    return [...navigationGroups, quickActionsGroup, branchesGroup];
  }, [
    activeLocationId,
    locations,
    memberRole,
    onOpenOperatorModal,
    router,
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
