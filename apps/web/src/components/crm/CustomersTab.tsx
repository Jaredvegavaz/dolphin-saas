"use client";

import { useMemo, useState } from "react";
import { Users } from "lucide-react";
import { formatCurrency, formatNumber } from "@dolphin/i18n";
import { Avatar, AvatarFallback, EmptyState } from "@dolphin/ui";
import { ListToolbar } from "@/components/screen/ListToolbar";
import { RowButton, RowList } from "@/components/screen/RowList";
import { esMxMessages, getInitials } from "@/lib/i18n";
import { matchesCustomerSegment, type CustomerSegmentKey } from "@/schemas/crm";
import { formatPhone } from "@/lib/phone";
import { CustomerDetailDrawer } from "./CustomerDetailDrawer";
import { CustomerFormSheet } from "./CustomerFormSheet";
import type { CrmLocationOptionDto, CrmPermissionsDto, CustomerRowDto } from "./types";

const GRID = "md:grid-cols-[minmax(0,1fr)_7rem_8rem_7rem_1rem]";

const SEGMENTS: ReadonlyArray<{ value: CustomerSegmentKey; label: string }> = [
  { value: "all", label: "Todos" },
  { value: "frequent", label: "Vienen seguido (3 visitas o más)" },
  { value: "vip", label: "Gastan más (más de $2,000)" },
  { value: "birthdayMonth", label: "Cumplen años este mes" },
  { value: "inactive30d", label: "Llevan un mes sin venir" },
];

interface CustomersTabProps {
  customers: CustomerRowDto[];
  locations: CrmLocationOptionDto[];
  activeLocation: CrmLocationOptionDto;
  permissions: CrmPermissionsDto;
  serverNowIso: string;
  creating: boolean;
  onCreatingChange: (creating: boolean) => void;
  onCustomersChange: (next: CustomerRowDto[]) => void;
}

export function CustomersTab({
  customers,
  locations,
  activeLocation,
  permissions,
  serverNowIso,
  creating,
  onCreatingChange,
  onCustomersChange,
}: CustomersTabProps) {
  const [segment, setSegment] = useState<CustomerSegmentKey>("all");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<CustomerRowDto | null>(null);
  const [openCustomerId, setOpenCustomerId] = useState<string | null>(null);

  const visibleCustomers = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const now = new Date(serverNowIso);
    return customers.filter(
      (customer) =>
        matchesCustomerSegment(customer, segment, now, activeLocation.timezone) &&
        [
          customer.fullName,
          customer.phoneE164,
          customer.email,
          customer.loyaltyCardCode,
          ...customer.tags,
        ]
          .join(" ")
          .toLowerCase()
          .includes(needle),
    );
  }, [activeLocation.timezone, customers, search, segment, serverNowIso]);

  function handleSaved(saved: CustomerRowDto) {
    const exists = customers.some((customer) => customer.id === saved.id);
    onCustomersChange(
      exists
        ? customers.map((customer) => (customer.id === saved.id ? saved : customer))
        : [saved, ...customers],
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <ListToolbar
        itemCount={customers.length}
        search={{ value: search, label: "Nombre o teléfono", onChange: setSearch }}
        filters={[
          {
            id: "segment",
            label: "Mostrar",
            value: segment,
            defaultValue: "all",
            options: SEGMENTS,
            onChange: (value) => setSegment(value as CustomerSegmentKey),
          },
        ]}
      />

      {visibleCustomers.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" aria-hidden="true" />}
          title={customers.length === 0 ? esMxMessages.crm.empty : "Ningún cliente coincide"}
          description={
            customers.length === 0
              ? "Con su nombre y teléfono basta para que empiece a juntar puntos."
              : "Cambia la búsqueda o quita los filtros."
          }
        />
      ) : (
        <RowList
          label={esMxMessages.crm.title}
          gridClassName={GRID}
          columns={[
            { label: "Cliente" },
            { label: "Visitas", align: "right" },
            { label: "Ha gastado", align: "right" },
            { label: "Puntos", align: "right" },
          ]}
        >
          {visibleCustomers.map((customer) => (
            <RowButton
              key={customer.id}
              gridClassName={GRID}
              title={customer.fullName}
              subtitle={<span className="tabular-nums">{formatPhone(customer.phoneE164) || customer.email}</span>}
              leading={
                <Avatar className="hidden h-10 w-10 shrink-0 sm:flex">
                  <AvatarFallback>{getInitials(customer.fullName)}</AvatarFallback>
                </Avatar>
              }
              onOpen={() => setOpenCustomerId(customer.id)}
            >
              <span className="tabular-nums hidden text-right text-sm text-[var(--ink-secondary)] md:block">
                {formatNumber(customer.totalVisits)}
              </span>
              <span className="tabular-nums text-right text-sm text-[var(--ink-secondary)]">
                {formatCurrency(customer.totalSpendCents)}
              </span>
              <span className="tabular-nums text-right text-sm font-semibold text-[var(--ink-primary)]">
                {formatNumber(customer.pointsBalance)}
                <span className="font-normal md:hidden"> puntos</span>
              </span>
            </RowButton>
          ))}
        </RowList>
      )}

      <CustomerFormSheet
        open={creating || editing !== null}
        onOpenChange={(open) => {
          if (open) return;
          setEditing(null);
          onCreatingChange(false);
        }}
        customer={editing}
        locations={locations}
        activeLocationId={activeLocation.id}
        onSaved={handleSaved}
      />

      <CustomerDetailDrawer
        customerId={openCustomerId}
        open={openCustomerId !== null}
        onOpenChange={(open) => !open && setOpenCustomerId(null)}
        canEditCustomers={permissions.canEditCustomers}
        canAdjustPoints={permissions.canAdjustPoints}
        onEditCustomer={(customer) => {
          setOpenCustomerId(null);
          setEditing(customer);
        }}
        onCustomerUpdated={handleSaved}
      />
    </div>
  );
}
