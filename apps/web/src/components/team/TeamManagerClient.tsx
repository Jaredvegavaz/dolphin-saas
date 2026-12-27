"use client";

import { useState, type ReactNode } from "react";
import { Copy, Plus, Users } from "lucide-react";
import {
  Avatar,
  AvatarFallback,
  Button,
  EmptyState,
  GlassPanel,
  StatusPill,
  toast,
} from "@dolphin/ui";
import { ListToolbar } from "@/components/screen/ListToolbar";
import { RowButton, RowList } from "@/components/screen/RowList";
import { ScreenHeader } from "@/components/screen/ScreenHeader";
import { esMxMessages, getInitials, POS_ROLE_LABELS } from "@/lib/i18n";
import type { LocationSummary } from "@/lib/session";
import { CreateEmployeeDialog } from "./CreateEmployeeDialog";
import {
  EmployeeDialog,
  ResetPinDialog,
  ToggleEmployeeDialog,
  type EmployeeRow,
} from "./EmployeeDialogs";

export interface TeamManagerClientProps {
  organizationSlug: string;
  employees: EmployeeRow[];
  locations: LocationSummary[];
  activeLocationId: string;
  canManageTeam: boolean;
  sectionTabs: ReactNode;
}

export function TeamManagerClient({
  organizationSlug,
  employees,
  locations,
  activeLocationId,
  canManageTeam,
  sectionTabs,
}: TeamManagerClientProps) {
  const [showsAllBranches, setShowsAllBranches] = useState(false);
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [openEmployee, setOpenEmployee] = useState<EmployeeRow | null>(null);
  const [pinTarget, setPinTarget] = useState<EmployeeRow | null>(null);
  const [toggleTarget, setToggleTarget] = useState<EmployeeRow | null>(null);

  // The branch is already chosen in the menu: the list follows it.
  const isHere = (employee: EmployeeRow) => employee.locationId === activeLocationId;
  const elsewhere = employees.filter((employee) => !isHere(employee)).length;
  const inScope = showsAllBranches ? employees : employees.filter(isHere);
  const visible = inScope.filter((employee) =>
    employee.fullName.toLowerCase().includes(search.trim().toLowerCase()),
  );

  async function copyStaffLink() {
    const url = `${window.location.origin}/acceso/${organizationSlug}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Enlace copiado. Tu equipo entra ahí con su PIN.");
    } catch {
      toast.error(`No pudimos copiarlo. El enlace es ${url}`);
    }
  }

  return (
    <GlassPanel plane={2} radius="window" className="flex flex-col gap-4 p-4 sm:p-6">
      <ScreenHeader
        title="Personal"
        actions={[
          {
            id: "staff-link",
            label: "Copiar enlace para entrar",
            icon: <Copy className="h-4 w-4" aria-hidden="true" />,
            onSelect: () => void copyStaffLink(),
          },
        ]}
        primary={
          canManageTeam
            ? {
                label: "Agregar empleado",
                icon: <Plus className="h-4 w-4" aria-hidden="true" />,
                onSelect: () => setCreating(true),
              }
            : null
        }
      />

      {sectionTabs}

      <ListToolbar
        itemCount={inScope.length}
        search={{ value: search, label: "Buscar por nombre", onChange: setSearch }}
      />

      {visible.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" aria-hidden="true" />}
          title={
            inScope.length === 0 ? esMxMessages.emptyStates.staff.title : "Nadie se llama así"
          }
          description={
            inScope.length === 0
              ? esMxMessages.emptyStates.staff.description
              : "Revisa el nombre que escribiste."
          }
        />
      ) : (
        <RowList label="Equipo">
          {visible.map((employee) => (
            <RowButton
              key={employee.id}
              gridClassName="md:grid-cols-[minmax(0,1fr)_auto_1rem]"
              title={employee.fullName}
              subtitle={[POS_ROLE_LABELS[employee.posRole], showsAllBranches ? employee.locationName : ""]
                .filter(Boolean)
                .join(" · ")}
              leading={
                <Avatar className="h-10 w-10 shrink-0">
                  <AvatarFallback>{getInitials(employee.fullName)}</AvatarFallback>
                </Avatar>
              }
              onOpen={() => setOpenEmployee(employee)}
            >
              <span>
                {!employee.isActive ? (
                  <StatusPill variant="neutral">Ya no entra</StatusPill>
                ) : !employee.hasPin ? (
                  <StatusPill variant="warning">Sin PIN</StatusPill>
                ) : null}
              </span>
            </RowButton>
          ))}
        </RowList>
      )}

      {elsewhere > 0 ? (
        <Button
          type="button"
          variant="ghost"
          className="-ml-3 self-start"
          onClick={() => setShowsAllBranches((shown) => !shown)}
        >
          {showsAllBranches ? "Ver solo esta sucursal" : "Ver también las otras sucursales"}
        </Button>
      ) : null}
      {canManageTeam ? null : (
        <p className="text-sm text-[var(--ink-secondary)]">
          Solo el dueño puede agregar personas o cambiar su PIN.
        </p>
      )}

      <EmployeeDialog
        employee={openEmployee}
        canManageTeam={canManageTeam}
        showBranch={elsewhere > 0}
        onClose={() => setOpenEmployee(null)}
        onChangePin={(employee) => {
          setOpenEmployee(null);
          setPinTarget(employee);
        }}
        onToggle={(employee) => {
          setOpenEmployee(null);
          setToggleTarget(employee);
        }}
      />

      {canManageTeam ? (
        <>
          <CreateEmployeeDialog
            open={creating}
            onOpenChange={setCreating}
            locations={locations}
            defaultLocationId={activeLocationId}
          />
          <ResetPinDialog employee={pinTarget} onClose={() => setPinTarget(null)} />
          <ToggleEmployeeDialog employee={toggleTarget} onClose={() => setToggleTarget(null)} />
        </>
      ) : null}
    </GlassPanel>
  );
}
