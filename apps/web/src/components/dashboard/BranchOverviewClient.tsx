"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Building2,
  ChefHat,
  CreditCard,
  KeyRound,
  Package,
  Receipt,
  Settings,
  UserCheck,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import {
  Badge,
  Button,
  GlassPanel,
  StatusPill,
  Switch,
  toast,
} from "@dolphin/ui";
import { toggleBranchOpenAction } from "@/actions/branch";
import { POS_ROLE_LABELS, TAX_ZONE_LABELS } from "@/lib/i18n";
import type { ActiveOperator } from "@/lib/operator-pin";
import type { LocationSummary, OrganizationSummary } from "@/lib/session";

export interface BranchOverviewClientProps {
  organization: OrganizationSummary;
  location: LocationSummary;
  locationsCount: number;
  activeEmployeesInBranch: number;
  totalEmployeesInOrg: number;
  operator: ActiveOperator | null;
  canToggleBranch: boolean;
}

const MODULE_SHORTCUTS = [
  {
    href: "/app/equipo",
    title: "Equipo y PINs",
    description: "Gestiona personal, roles POS y claves de acceso",
    icon: Users,
    badge: "Activo",
    variant: "available" as const,
  },
  {
    href: "/app/mesas",
    title: "Mesas",
    description: "Plano de salón y zonas de servicio",
    icon: UtensilsCrossed,
    badge: "Fase F1",
    variant: "neutral" as const,
  },
  {
    href: "/app/pedidos",
    title: "Pedidos y Cocina",
    description: "Comandas en tiempo real y KDS",
    icon: ChefHat,
    badge: "Fase F1–F2",
    variant: "neutral" as const,
  },
  {
    href: "/app/menu",
    title: "Menú y Precios",
    description: "Platillos, modificadores e impuestos MX",
    icon: Receipt,
    badge: "Fase F1",
    variant: "neutral" as const,
  },
  {
    href: "/app/inventario",
    title: "Inventario",
    description: "Insumos, recetas y existencias",
    icon: Package,
    badge: "Fase F3",
    variant: "neutral" as const,
  },
  {
    href: "/app/clientes",
    title: "Clientes y Tienda",
    description: "Directorio CRM, lealtad y pedidos QR",
    icon: UserCheck,
    badge: "Fase F4",
    variant: "neutral" as const,
  },
  {
    href: "/app/finanzas",
    title: "Finanzas y CFDI",
    description: "Cortes de caja, pólizas y facturación",
    icon: CreditCard,
    badge: "Fase F5",
    variant: "neutral" as const,
  },
  {
    href: "/app/configuracion",
    title: "Configuración",
    description: "Datos fiscales, sucursales e impresoras",
    icon: Settings,
    badge: "Sistema",
    variant: "occupied" as const,
  },
] as const;

export function BranchOverviewClient({
  organization,
  location,
  locationsCount,
  activeEmployeesInBranch,
  totalEmployeesInOrg,
  operator,
  canToggleBranch,
}: BranchOverviewClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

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

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <GlassPanel plane={1} radius="card" className="flex flex-col gap-1.5 p-4">
            <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)]">
              <span>Zona fiscal</span>
              <Receipt className="h-4 w-4 text-[var(--accent-secondary)]" aria-hidden="true" />
            </div>
            <p className="tabular-nums text-lg font-semibold text-[var(--ink-primary)]">
              {location.taxZone === "BORDER_8" ? "Frontera 8%" : "General 16%"}
            </p>
            <p className="text-xs text-[var(--ink-muted)]">
              Zona horaria: {location.timezone}
            </p>
          </GlassPanel>

          <GlassPanel plane={1} radius="card" className="flex flex-col gap-1.5 p-4">
            <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)]">
              <span>Sucursales activas</span>
              <Building2 className="h-4 w-4 text-[var(--accent-secondary)]" aria-hidden="true" />
            </div>
            <p className="tabular-nums text-lg font-semibold text-[var(--ink-primary)]">
              {locationsCount}
            </p>
            <p className="text-xs text-[var(--ink-muted)]">
              Tienda pública: /r/{organization.slug}
            </p>
          </GlassPanel>

          <GlassPanel plane={1} radius="card" className="flex flex-col gap-1.5 p-4">
            <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)]">
              <span>Personal activo</span>
              <Users className="h-4 w-4 text-[var(--accent-secondary)]" aria-hidden="true" />
            </div>
            <p className="tabular-nums text-lg font-semibold text-[var(--ink-primary)]">
              {activeEmployeesInBranch} en sucursal
            </p>
            <p className="tabular-nums text-xs text-[var(--ink-muted)]">
              {totalEmployeesInOrg} en todo el restaurante
            </p>
          </GlassPanel>

          <GlassPanel plane={1} radius="card" className="flex flex-col gap-1.5 p-4">
            <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)]">
              <span>Operador en turno</span>
              <KeyRound className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
            </div>
            <p className="truncate text-lg font-semibold text-[var(--ink-primary)]">
              {operator ? operator.fullName : "Sin asignar"}
            </p>
            <p className="text-xs text-[var(--ink-muted)]">
              {operator
                ? POS_ROLE_LABELS[operator.posRole]
                : "Usa el botón Operador · PIN arriba"}
            </p>
          </GlassPanel>
        </div>
      </GlassPanel>

      <section aria-labelledby="shortcuts-heading" className="flex flex-col gap-3">
        <div className="flex items-center justify-between px-1">
          <h2
            id="shortcuts-heading"
            className="text-base font-semibold tracking-[-0.01em] text-[var(--ink-primary)]"
          >
            Módulos operativos
          </h2>
          <Button asChild variant="glass" size="sm">
            <Link href="/app/equipo">
              <span>Administrar equipo</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {MODULE_SHORTCUTS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="spatial-focus-ring group block rounded-[var(--radius-card)]"
              >
                <GlassPanel
                  plane={1}
                  radius="card"
                  className="spatial-hover-glass flex h-full flex-col justify-between gap-3 p-4 transition-transform duration-150 group-active:scale-[0.98]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <Badge variant={item.variant} size="sm">
                      {item.badge}
                    </Badge>
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="text-sm font-semibold text-[var(--ink-primary)]">
                      {item.title}
                    </span>
                    <span className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                      {item.description}
                    </span>
                  </div>
                </GlassPanel>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
