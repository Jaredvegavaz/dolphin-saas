"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import {
  Check,
  Copy,
  KeyRound,
  Link2,
  Plus,
  ShieldAlert,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";
import {
  Avatar,
  AvatarFallback,
  Badge,
  Button,
  EmptyState,
  GlassPanel,
  StatusPill,
  toast,
} from "@dolphin/ui";
import { esMxMessages, getInitials, POS_ROLE_LABELS } from "@/lib/i18n";
import type { LocationSummary } from "@/lib/session";
import { CreateEmployeeDialog } from "./CreateEmployeeDialog";
import {
  ResetPinDialog,
  ToggleEmployeeDialog,
  type EmployeeRow,
} from "./EmployeeDialogs";

const subscribeNoop = () => () => {};

export interface TeamManagerClientProps {
  organizationSlug: string;
  employees: EmployeeRow[];
  locations: LocationSummary[];
  activeLocationId: string;
  canManageTeam: boolean;
}

export function TeamManagerClient({
  organizationSlug,
  employees,
  locations,
  activeLocationId,
  canManageTeam,
}: TeamManagerClientProps) {
  const [branchFilter, setBranchFilter] = useState<string>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [pinTarget, setPinTarget] = useState<EmployeeRow | null>(null);
  const [toggleTarget, setToggleTarget] = useState<EmployeeRow | null>(null);
  const [copied, setCopied] = useState(false);
  const origin = useSyncExternalStore(
    subscribeNoop,
    () => window.location.origin,
    () => "",
  );

  const staffRelativePath = `/acceso/${organizationSlug}`;
  const fullStaffUrl = origin ? `${origin}${staffRelativePath}` : staffRelativePath;

  async function handleCopyStaffLink() {
    const urlToCopy =
      typeof window !== "undefined"
        ? `${window.location.origin}${staffRelativePath}`
        : staffRelativePath;
    try {
      await navigator.clipboard.writeText(urlToCopy);
      setCopied(true);
      toast.success("Enlace copiado para empleados");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("No se pudo copiar automáticamente. Copia la ruta mostrada.");
    }
  }

  const filteredEmployees = useMemo(() => {
    if (branchFilter === "all") return employees;
    return employees.filter((emp) => emp.locationId === branchFilter);
  }, [branchFilter, employees]);

  return (
    <div className="flex flex-col gap-5">
      <GlassPanel
        plane={1}
        radius="card"
        className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center sm:p-5"
      >
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary)]">
            <Link2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-[var(--ink-primary)]">
                Enlace directo para empleados
              </span>
              <Badge variant="occupied" size="sm">
                Código: {organizationSlug}
              </Badge>
            </div>
            <p className="text-xs text-[var(--ink-secondary)]">
              Tu equipo entra con este enlace y su PIN, sin correos ni contraseñas.
            </p>
            <code className="truncate font-mono text-xs text-[var(--accent-secondary)]">
              {fullStaffUrl}
            </code>
          </div>
        </div>

        <Button
          type="button"
          variant="glass"
          size="md"
          shape="control"
          onClick={handleCopyStaffLink}
          className="shrink-0"
        >
          {copied ? (
            <Check className="h-4 w-4 text-[var(--status-available)]" aria-hidden="true" />
          ) : (
            <Copy className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{copied ? "Enlace copiado" : "Copiar enlace para empleados"}</span>
        </Button>
      </GlassPanel>

      <GlassPanel
        plane={2}
        radius="window"
        className="flex flex-col gap-5 p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
              Equipo
            </h1>
            <p className="text-sm text-[var(--ink-secondary)]">
              Empleados, su puesto y su PIN en cada sucursal.
            </p>
          </div>

          {canManageTeam ? (
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Agregar empleado</span>
            </Button>
          ) : null}
        </div>

        {!canManageTeam ? (
          <GlassPanel
            plane={1}
            radius="card"
            className="flex items-center gap-3 p-3.5 text-sm text-[var(--ink-secondary)]"
          >
            <ShieldAlert
              className="h-5 w-5 shrink-0 text-[var(--status-warning)]"
              aria-hidden="true"
            />
            <span>
              Vista de solo lectura. Solo propietarios o administradores pueden
              crear personal o restablecer PINs.
            </span>
          </GlassPanel>
        ) : null}

        <div
          role="group"
          aria-label="Filtrar equipo por sucursal"
          className="flex flex-wrap items-center gap-2"
        >
          <Button
            type="button"
            variant={branchFilter === "all" ? "brand" : "glass"}
            size="sm"
            aria-pressed={branchFilter === "all"}
            onClick={() => setBranchFilter("all")}
          >
            Todas ({employees.length})
          </Button>
          {locations.map((loc) => {
            const count = employees.filter((e) => e.locationId === loc.id).length;
            return (
              <Button
                key={loc.id}
                type="button"
                variant={branchFilter === loc.id ? "brand" : "glass"}
                size="sm"
                aria-pressed={branchFilter === loc.id}
                onClick={() => setBranchFilter(loc.id)}
              >
                {loc.name} ({count})
              </Button>
            );
          })}
        </div>

        {filteredEmployees.length === 0 ? (
          <EmptyState
            icon={<Users className="h-6 w-6" aria-hidden="true" />}
            title={esMxMessages.emptyStates.staff.title}
            description={esMxMessages.emptyStates.staff.description}
            action={
              canManageTeam ? (
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => setCreateOpen(true)}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Agregar empleado</span>
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {filteredEmployees.map((emp) => (
              <GlassPanel
                key={emp.id}
                plane={1}
                radius="card"
                className="flex flex-col justify-between gap-4 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar size="md">
                      <AvatarFallback>{getInitials(emp.fullName)}</AvatarFallback>
                    </Avatar>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                        {emp.fullName}
                      </span>
                      <span className="truncate text-xs text-[var(--ink-secondary)]">
                        {emp.locationName}
                        {emp.badgeCode ? ` · ${emp.badgeCode}` : ""}
                      </span>
                    </div>
                  </div>

                  <StatusPill variant={emp.isActive ? "available" : "neutral"}>
                    {emp.isActive
                      ? esMxMessages.common.active
                      : esMxMessages.common.inactive}
                  </StatusPill>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="occupied" size="sm">
                      {POS_ROLE_LABELS[emp.posRole]}
                    </Badge>
                    <Badge variant={emp.hasPin ? "available" : "warning"} size="sm">
                      {emp.hasPin ? "PIN configurado" : "Sin PIN"}
                    </Badge>
                  </div>

                  {canManageTeam ? (
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="glass"
                        size="sm"
                        shape="control"
                        onClick={() => setPinTarget(emp)}
                      >
                        <KeyRound className="h-4 w-4" aria-hidden="true" />
                        <span>PIN</span>
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        shape="control"
                        onClick={() => setToggleTarget(emp)}
                        aria-label={
                          emp.isActive
                            ? `Desactivar a ${emp.fullName}`
                            : `Reactivar a ${emp.fullName}`
                        }
                      >
                        {emp.isActive ? (
                          <UserX className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <UserCheck className="h-4 w-4" aria-hidden="true" />
                        )}
                      </Button>
                    </div>
                  ) : null}
                </div>
              </GlassPanel>
            ))}
          </div>
        )}
      </GlassPanel>

      {canManageTeam ? (
        <>
          <CreateEmployeeDialog
            open={createOpen}
            onOpenChange={setCreateOpen}
            locations={locations}
            defaultLocationId={activeLocationId}
          />
          <ResetPinDialog
            employee={pinTarget}
            onClose={() => setPinTarget(null)}
          />
          <ToggleEmployeeDialog
            employee={toggleTarget}
            onClose={() => setToggleTarget(null)}
          />
        </>
      ) : null}
    </div>
  );
}
