"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button, GlassPanel, toast } from "@dolphin/ui";
import type { FounderApplicationStatus } from "@dolphin/db";
import { setFounderStatusAction } from "@/actions/founders-admin";
import { InvitationReady, type IssuedInvitation } from "./InvitationReady";

export interface FounderApplicationDto {
  id: string;
  restaurantName: string;
  contactName: string;
  phone: string;
  email: string;
  city: string;
  branchCount: number;
  currentSystem: string | null;
  notes: string | null;
  /** REGISTERED is not stored: it means that the account already exists. */
  status: FounderApplicationStatus | "REGISTERED";
  createdAtLabel: string;
}

const STATUS = {
  NEW: { label: "Nueva", variant: "occupied" },
  CONTACTED: { label: "Contactado", variant: "neutral" },
  INVITED: { label: "Código creado", variant: "neutral" },
  REGISTERED: { label: "Cuenta creada", variant: "available" },
  DECLINED: { label: "Descartada", variant: "neutral" },
} as const;

export function FounderApplicationCard({
  application,
  invitation,
  inviting,
  onInvite,
}: {
  application: FounderApplicationDto;
  invitation?: IssuedInvitation;
  inviting: boolean;
  onInvite: () => Promise<void>;
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const { status } = application;

  async function changeStatus(next: "NEW" | "CONTACTED" | "DECLINED") {
    setSaving(true);
    try {
      const result = await setFounderStatusAction({ applicationId: application.id, status: next });
      if (result.ok) router.refresh();
      else toast.error(result.error);
    } catch {
      toast.error("No pudimos guardar el cambio. Revisa tu conexión.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <GlassPanel asChild plane={2} radius="sheet">
      <li className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="break-words text-lg font-medium text-[var(--ink-primary)]">
              {application.restaurantName}
            </h2>
            <p className="text-sm text-[var(--ink-secondary)]">
              {application.city} · {application.branchCount}{" "}
              {application.branchCount === 1 ? "sucursal" : "sucursales"} ·{" "}
              {application.createdAtLabel}
            </p>
          </div>
          <Badge variant={STATUS[status].variant}>{STATUS[status].label}</Badge>
        </div>

        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <Detail label="Contacto" value={application.contactName} />
          <Detail label="WhatsApp" value={application.phone} />
          <Detail label="Correo" value={application.email} />
          <Detail label="Con qué cobra hoy" value={application.currentSystem ?? "No lo dijo"} />
          {application.notes ? (
            <Detail label="Quiere resolver" value={application.notes} wide />
          ) : null}
        </dl>

        {invitation ? (
          <InvitationReady invitation={invitation} phone={application.phone} />
        ) : null}

        {status === "REGISTERED" ? null : (
          <div className="flex flex-wrap gap-2">
            {status === "DECLINED" ? (
              <Button type="button" variant="glass" size="sm" loading={saving} onClick={() => void changeStatus("NEW")}>
                Recuperar
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  variant={invitation ? "glass" : "primary"}
                  size="sm"
                  loading={inviting}
                  onClick={() => void onInvite()}
                >
                  {status === "INVITED" ? "Crear otro código" : "Crear código"}
                </Button>
                {status === "NEW" ? (
                  <Button type="button" variant="glass" size="sm" disabled={saving} onClick={() => void changeStatus("CONTACTED")}>
                    Ya lo contacté
                  </Button>
                ) : null}
                {status === "INVITED" ? null : (
                  <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={() => void changeStatus("DECLINED")}>
                    Descartar
                  </Button>
                )}
              </>
            )}
          </div>
        )}
      </li>
    </GlassPanel>
  );
}

function Detail({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-[var(--ink-secondary)]">{label}</dt>
      <dd className="break-words text-[var(--ink-primary)]">{value}</dd>
    </div>
  );
}
