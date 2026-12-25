"use client";

import { Button, toast } from "@dolphin/ui";
import { INVITATION_VALID_DAYS } from "@/lib/founder-terms";

export interface IssuedInvitation {
  email: string;
  code: string;
}

/** The code is shown only here: the server keeps just its digest. */
export function InvitationReady({
  invitation,
  phone,
}: {
  invitation: IssuedInvitation;
  phone?: string;
}) {
  function buildMessage(): string {
    const url = new URL("/registro", window.location.origin);
    url.searchParams.set("codigo", invitation.code);
    url.searchParams.set("correo", invitation.email);
    return [
      "¡Bienvenido a Dolphin como Socio Fundador!",
      `Crea tu cuenta aquí con el correo ${invitation.email}:`,
      url.toString(),
      `Tu código es ${invitation.code}. Sirve una sola vez y vence en ${INVITATION_VALID_DAYS} días.`,
    ].join("\n");
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(buildMessage());
      toast.success("Mensaje copiado");
    } catch {
      toast.error("No se pudo copiar. Anota el código que ves en pantalla.");
    }
  }

  function handleWhatsApp() {
    const text = encodeURIComponent(buildMessage());
    window.open(`https://wa.me/52${phone}?text=${text}`, "_blank", "noopener,noreferrer");
  }

  return (
    <div
      role="status"
      className="flex flex-col gap-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4"
    >
      <p className="text-sm text-[var(--ink-secondary)]">
        Código para {invitation.email}. Mándalo ahora: no se vuelve a mostrar.
      </p>
      <p className="font-mono text-2xl font-medium text-[var(--ink-primary)]">{invitation.code}</p>
      <div className="flex flex-wrap gap-2">
        {phone ? (
          <Button type="button" variant="primary" size="sm" onClick={handleWhatsApp}>
            Mandar por WhatsApp
          </Button>
        ) : null}
        <Button type="button" variant="glass" size="sm" onClick={() => void handleCopy()}>
          Copiar mensaje
        </Button>
      </div>
    </div>
  );
}
