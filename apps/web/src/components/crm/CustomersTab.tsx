"use client";

import { useMemo, useState } from "react";
import {
  Award,
  Cake,
  Clock,
  Eye,
  Pencil,
  Phone,
  Plus,
  Search,
  Sparkles,
  Users,
} from "lucide-react";
import { formatCurrency, formatDate, formatNumber } from "@dolphin/i18n";
import {
  Avatar,
  AvatarFallback,
  Badge,
  Button,
  EmptyState,
  GlassPanel,
  Input,
  PillBar,
  StatusPill,
  type PillBarItem,
} from "@dolphin/ui";
import { esMxMessages, getInitials } from "@/lib/i18n";
import {
  matchesCustomerSegment,
  type CustomerSegmentKey,
} from "@/schemas/crm";
import { CustomerDetailDrawer } from "./CustomerDetailDrawer";
import { CustomerFormSheet } from "./CustomerFormSheet";
import type {
  CrmLocationOptionDto,
  CrmPermissionsDto,
  CustomerRowDto,
} from "./types";

interface CustomersTabProps {
  customers: CustomerRowDto[];
  locations: CrmLocationOptionDto[];
  activeLocation: CrmLocationOptionDto;
  permissions: CrmPermissionsDto;
  serverNowIso: string;
  onCustomersChange: (next: CustomerRowDto[]) => void;
}

const SEGMENT_LABELS: Record<CustomerSegmentKey, string> = {
  all: "Todos",
  vip: "VIP >$2,000",
  frequent: "Frecuentes >=3 visitas",
  birthdayMonth: "Cumpleaños del mes",
  inactive30d: "Inactivos >30d",
};

export function CustomersTab({
  customers,
  locations,
  activeLocation,
  permissions,
  serverNowIso,
  onCustomersChange,
}: CustomersTabProps) {
  const [segment, setSegment] = useState<CustomerSegmentKey>("all");
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerRowDto | null>(
    null,
  );
  const [detailCustomerId, setDetailCustomerId] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const serverNow = useMemo(() => new Date(serverNowIso), [serverNowIso]);

  const segmentCounts = useMemo(() => {
    const counts: Record<CustomerSegmentKey, number> = {
      all: customers.length,
      vip: 0,
      frequent: 0,
      birthdayMonth: 0,
      inactive30d: 0,
    };
    for (const c of customers) {
      if (matchesCustomerSegment(c, "vip", serverNow, activeLocation.timezone)) {
        counts.vip += 1;
      }
      if (
        matchesCustomerSegment(
          c,
          "frequent",
          serverNow,
          activeLocation.timezone,
        )
      ) {
        counts.frequent += 1;
      }
      if (
        matchesCustomerSegment(
          c,
          "birthdayMonth",
          serverNow,
          activeLocation.timezone,
        )
      ) {
        counts.birthdayMonth += 1;
      }
      if (
        matchesCustomerSegment(
          c,
          "inactive30d",
          serverNow,
          activeLocation.timezone,
        )
      ) {
        counts.inactive30d += 1;
      }
    }
    return counts;
  }, [activeLocation.timezone, customers, serverNow]);

  const segmentItems: PillBarItem[] = [
    {
      id: "all",
      label: SEGMENT_LABELS.all,
      count: segmentCounts.all,
      icon: <Users className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: "vip",
      label: SEGMENT_LABELS.vip,
      count: segmentCounts.vip,
      icon: <Sparkles className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: "frequent",
      label: SEGMENT_LABELS.frequent,
      count: segmentCounts.frequent,
      icon: <Award className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: "birthdayMonth",
      label: SEGMENT_LABELS.birthdayMonth,
      count: segmentCounts.birthdayMonth,
      icon: <Cake className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: "inactive30d",
      label: SEGMENT_LABELS.inactive30d,
      count: segmentCounts.inactive30d,
      icon: <Clock className="h-4 w-4" aria-hidden="true" />,
    },
  ];

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (!matchesCustomerSegment(c, segment, serverNow, activeLocation.timezone)) {
        return false;
      }
      if (!q) return true;
      return (
        c.fullName.toLowerCase().includes(q) ||
        (c.phoneE164?.toLowerCase().includes(q) ?? false) ||
        (c.email?.toLowerCase().includes(q) ?? false) ||
        (c.loyaltyCardCode?.toLowerCase().includes(q) ?? false) ||
        c.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [activeLocation.timezone, customers, search, segment, serverNow]);

  const handleCustomerSaved = (saved: CustomerRowDto) => {
    const exists = customers.some((c) => c.id === saved.id);
    if (exists) {
      onCustomersChange(customers.map((c) => (c.id === saved.id ? saved : c)));
    } else {
      onCustomersChange([saved, ...customers]);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={esMxMessages.crm.searchPlaceholder}
            aria-label={esMxMessages.crm.searchPlaceholder}
            className="pl-9"
          />
        </div>

        {permissions.canEditCustomers ? (
          <Button
            variant="primary"
            className="min-h-11"
            onClick={() => {
              setEditingCustomer(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{esMxMessages.crm.newCustomer}</span>
          </Button>
        ) : null}
      </div>

      <PillBar
        items={segmentItems}
        value={segment}
        onValueChange={(val) => setSegment(val as CustomerSegmentKey)}
        ariaLabel="Segmentos de clientes"
      />

      {filteredCustomers.length === 0 ? (
        <GlassPanel plane={1} radius="card" className="p-4">
          <EmptyState
            icon={<Users className="h-7 w-7" />}
            title={esMxMessages.crm.empty}
            description="Ajusta el filtro de segmento o crea un nuevo perfil de cliente con su teléfono para comenzar a acumular visitas."
          />
        </GlassPanel>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {filteredCustomers.map((customer) => {
            const isVip = matchesCustomerSegment(
              customer,
              "vip",
              serverNow,
              activeLocation.timezone,
            );
            const isBirthday = matchesCustomerSegment(
              customer,
              "birthdayMonth",
              serverNow,
              activeLocation.timezone,
            );
            const isInactive = matchesCustomerSegment(
              customer,
              "inactive30d",
              serverNow,
              activeLocation.timezone,
            );

            return (
              <GlassPanel
                key={customer.id}
                plane={1}
                radius="card"
                className="flex flex-col justify-between gap-3.5 p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <Avatar className="h-11 w-11 shrink-0">
                      <AvatarFallback>
                        {getInitials(customer.fullName)}
                      </AvatarFallback>
                    </Avatar>

                    <div className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold text-[var(--ink-primary)]">
                          {customer.fullName}
                        </h3>
                        {isVip ? (
                          <Badge variant="available" size="sm">
                            VIP
                          </Badge>
                        ) : null}
                        {isBirthday ? (
                          <Badge variant="warning" size="sm">
                            Cumpleaños
                          </Badge>
                        ) : null}
                        {isInactive ? (
                          <StatusPill variant="danger">&gt;30d inactivo</StatusPill>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 text-xs text-[var(--ink-secondary)]">
                        {customer.phoneE164 ? (
                          <span className="tabular-nums inline-flex items-center gap-1">
                            <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                            {customer.phoneE164}
                          </span>
                        ) : null}
                        {customer.loyaltyCardCode ? (
                          <span className="font-mono text-[var(--ink-muted)]">
                            {customer.loyaltyCardCode}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="pl-14 sm:ml-auto sm:pl-0 sm:text-right">
                    <p className="tabular-nums text-base font-semibold text-[var(--ink-primary)]">
                      {formatNumber(customer.pointsBalance)} pts
                    </p>
                    <p className="tabular-nums text-xs text-[var(--ink-muted)]">
                      {formatNumber(customer.totalVisits)} visitas ·{" "}
                      {formatCurrency(customer.totalSpendCents)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {customer.tags.slice(0, 4).map((tag) => (
                      <Badge key={tag} variant="neutral" size="sm">
                        {tag}
                      </Badge>
                    ))}
                    {customer.lastVisitAtIso ? (
                      <span className="tabular-nums text-xs text-[var(--ink-muted)]">
                        Última visita:{" "}
                        {formatDate(customer.lastVisitAtIso, {
                          timeZone: activeLocation.timezone,
                        })}
                      </span>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-2">
                    {permissions.canEditCustomers ? (
                      <Button
                        type="button"
                        variant="glass"
                        size="sm"
                        className="min-h-11"
                        onClick={() => {
                          setEditingCustomer(customer);
                          setFormOpen(true);
                        }}
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                        <span>{esMxMessages.common.edit}</span>
                      </Button>
                    ) : null}

                    <Button
                      type="button"
                      variant="glass"
                      size="sm"
                      className="min-h-11"
                      onClick={() => {
                        setDetailCustomerId(customer.id);
                        setDetailOpen(true);
                      }}
                    >
                      <Eye className="h-4 w-4" aria-hidden="true" />
                      <span>{esMxMessages.crm.actions.viewProfile}</span>
                    </Button>
                  </div>
                </div>
              </GlassPanel>
            );
          })}
        </div>
      )}

      <CustomerFormSheet
        open={formOpen}
        onOpenChange={setFormOpen}
        customer={editingCustomer}
        locations={locations}
        activeLocationId={activeLocation.id}
        onSaved={handleCustomerSaved}
      />

      <CustomerDetailDrawer
        customerId={detailCustomerId}
        open={detailOpen}
        onOpenChange={setDetailOpen}
        canEditCustomers={permissions.canEditCustomers}
        canAdjustPoints={permissions.canAdjustPoints}
        onEditCustomer={(cust) => {
          setDetailOpen(false);
          setEditingCustomer(cust);
          setFormOpen(true);
        }}
        onCustomerUpdated={handleCustomerSaved}
      />
    </div>
  );
}
