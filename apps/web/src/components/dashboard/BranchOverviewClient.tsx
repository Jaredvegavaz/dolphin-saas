"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Badge,
  GlassPanel,
  StatusPill,
  Switch,
  toast,
} from "@dolphin/ui";
import { toggleBranchOpenAction } from "@/actions/branch";
import { TAX_ZONE_LABELS } from "@/lib/i18n";
import { NavRow } from "@/components/shell/AppSidebar";
import {
  getVisibleAppNavGroups,
  getVisibleAppNavItems,
  type AppNavIconKey,
} from "@/components/shell/nav-items";
import type { MemberRole } from "@dolphin/db";
import type { BranchNowSummary } from "@/lib/branch-now";
import type { LocationSummary, OrganizationSummary } from "@/lib/session";

export interface BranchOverviewClientProps {
  organization: OrganizationSummary;
  location: LocationSummary;
  memberRole: MemberRole;
  now: BranchNowSummary;
  canToggleBranch: boolean;
}

const SECTION_HEADING =
  "px-1 text-base font-semibold tracking-[-0.01em] text-[var(--ink-primary)]";

interface NowCard {
  navId: AppNavIconKey;
  label: string;
  value: string;
  detail: string;
}

function buildNowCards(now: BranchNowSummary, timezone: string): NowCard[] {
  return [
    {
      navId: "orders",
      label: "Cuentas abiertas",
      value: String(now.openOrders),
      detail: "Pedidos sin cobrar",
    },
    {
      navId: "tables",
      label: "Mesas ocupadas",
      value: `${now.occupiedTables} de ${now.totalTables}`,
      detail: "En todos los salones",
    },
    {
      navId: "kds",
      label: "En cocina",
      value: String(now.kitchenOrders),
      detail: "Pedidos sin entregar",
    },
    {
      navId: "cash",
      label: "Turno de caja",
      value: now.shift ? "Abierto" : "Cerrado",
      detail: now.shift
        ? `Desde ${new Intl.DateTimeFormat("es-MX", {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: timezone,
          }).format(new Date(now.shift.openedAtIso))}`
        : "Ábrelo para cobrar en efectivo",
    },
  ];
}

export function BranchOverviewClient({
  organization,
  location,
  memberRole,
  now,
  canToggleBranch,
}: BranchOverviewClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const navGroups = getVisibleAppNavGroups(memberRole);
  const visibleItems = new Map(
    getVisibleAppNavItems(memberRole).map((item) => [item.id, item]),
  );
  const nowCards = buildNowCards(now, location.timezone);

  function handleToggleBranch(nextOpen: boolean) {
    startTransition(async () => {
      const result = await toggleBranchOpenAction({
        locationId: location.id,
        isOpen: nextOpen,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        nextOpen
          ? `${location.name} marcada como abierta`
          : `${location.name} marcada como cerrada`,
      );
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <GlassPanel
        plane={2}
        radius="window"
        className="flex flex-col gap-5 p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
                {location.name}
              </h1>
              <StatusPill variant={location.isOpen ? "available" : "warning"}>
                {location.isOpen ? "Abierta" : "Cerrada"}
              </StatusPill>
              <Badge variant="occupied" size="sm">
                {TAX_ZONE_LABELS[location.taxZone]}
              </Badge>
            </div>
            <p className="text-sm text-[var(--ink-secondary)]">
              {organization.name}
              {location.address ? ` · ${location.address}` : ""}
              {location.postalCode ? ` · CP ${location.postalCode}` : ""}
            </p>
          </div>

          <div className="flex items-center gap-3 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--glass-plane-1)] px-4 py-2">
            <span className="text-xs font-medium text-[var(--ink-secondary)]">
              Estado de sucursal
            </span>
            <Switch
              checked={location.isOpen}
              disabled={!canToggleBranch || isPending}
              onCheckedChange={handleToggleBranch}
              aria-label="Cambiar estado abierta o cerrada de la sucursal"
            />
            <span className="text-xs font-semibold text-[var(--ink-primary)]">
              {location.isOpen ? "Abierta" : "Cerrada"}
            </span>
          </div>
        </div>
      </GlassPanel>

      <section aria-labelledby="now-heading" className="flex flex-col gap-3">
        <h2 id="now-heading" className={SECTION_HEADING}>
          Ahora mismo
        </h2>
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {nowCards.map((card) => {
            const item = visibleItems.get(card.navId);
            if (!item) return null;
            const Icon = item.icon;
            return (
              <li key={card.navId}>
                <Link
                  href={item.href}
                  className="spatial-focus-ring block h-full rounded-[var(--radius-card)]"
                >
                  <GlassPanel
                    plane={1}
                    radius="card"
                    className="spatial-hover-glass flex h-full flex-col gap-1.5 p-4"
                  >
                    <span className="flex items-center justify-between gap-2 text-sm text-[var(--ink-secondary)]">
                      {card.label}
                      <Icon
                        className="h-4 w-4 shrink-0 text-[var(--accent-secondary)]"
                        aria-hidden="true"
                      />
                    </span>
                    <span className="tabular-nums text-xl font-semibold text-[var(--ink-primary)]">
                      {card.value}
                    </span>
                    <span className="text-xs text-[var(--ink-secondary)]">
                      {card.detail}
                    </span>
                  </GlassPanel>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="sections-heading" className="flex flex-col gap-3">
        <h2 id="sections-heading" className={SECTION_HEADING}>
          Todo Dolphin
        </h2>
        <GlassPanel
          plane={1}
          radius="sheet"
          className="grid gap-x-4 gap-y-6 p-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          {navGroups.map((group) => (
            <div key={group.id}>
              <h3 className="px-3 pb-1 text-sm font-semibold text-[var(--ink-secondary)]">
                {group.label}
              </h3>
              <ul>
                {group.items.map((item) => (
                  <li key={item.id}>
                    <NavRow item={item} active={false} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </GlassPanel>
      </section>
    </div>
  );
}
