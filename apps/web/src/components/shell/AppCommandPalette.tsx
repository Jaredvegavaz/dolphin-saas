"use client";

import { useMemo, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  ChefHat,
  Clock,
  ConciergeBell,
  CreditCard,
  KeyRound,
  LayoutDashboard,
  MonitorSmartphone,
  Moon,
  Package,
  Printer,
  Settings,
  Sun,
  Truck,
  Users,
  UtensilsCrossed,
  UserCheck,
  Wallet,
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
import { getVisibleAppNavItems, type AppNavIconKey } from "./nav-items";

export interface AppCommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  memberRole: MemberRole;
  locations: LocationSummary[];
  activeLocationId: string;
  onOpenOperatorModal: () => void;
}

const NAV_ICON_MAP: Record<AppNavIconKey, React.ReactNode> = {
  dashboard: <LayoutDashboard className="h-4 w-4" aria-hidden="true" />,
  pos: <MonitorSmartphone className="h-4 w-4" aria-hidden="true" />,
  kds: <ChefHat className="h-4 w-4" aria-hidden="true" />,
  waiter: <ConciergeBell className="h-4 w-4" aria-hidden="true" />,
  tables: <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />,
  orders: <ChefHat className="h-4 w-4" aria-hidden="true" />,
  menu: <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />,
  cash: <Wallet className="h-4 w-4" aria-hidden="true" />,
  inventory: <Package className="h-4 w-4" aria-hidden="true" />,
  purchasing: <Truck className="h-4 w-4" aria-hidden="true" />,
  customers: <UserCheck className="h-4 w-4" aria-hidden="true" />,
  finance: <CreditCard className="h-4 w-4" aria-hidden="true" />,
  printers: <Printer className="h-4 w-4" aria-hidden="true" />,
  staff: <Users className="h-4 w-4" aria-hidden="true" />,
  hr: <Clock className="h-4 w-4" aria-hidden="true" />,
  settings: <Settings className="h-4 w-4" aria-hidden="true" />,
};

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
    const visibleItems = getVisibleAppNavItems(memberRole);
    const navigationGroup: CommandPaletteGroup = {
      heading: esMxMessages.commandPalette.groups.navigation,
      items: visibleItems.map((item) => ({
        id: `nav-${item.id}`,
        label: item.label,
        keywords: item.keywords,
        icon: NAV_ICON_MAP[item.id],
        onSelect: () => router.push(item.href),
      })),
    };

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

    return [navigationGroup, quickActionsGroup, branchesGroup];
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
