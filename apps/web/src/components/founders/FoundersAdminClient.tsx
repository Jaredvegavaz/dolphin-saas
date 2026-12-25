"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button, EmptyState, FormField, GlassPanel, Input, toast } from "@dolphin/ui";
import { inviteFounderAction } from "@/actions/founders-admin";
import { FOUNDER_PLACES } from "@/lib/founder-terms";
import { FounderApplicationCard, type FounderApplicationDto } from "./FounderApplicationCard";
import { InvitationReady, type IssuedInvitation } from "./InvitationReady";

export function FoundersAdminClient({
  applications,
}: {
  applications: readonly FounderApplicationDto[];
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>();
  const [issued, setIssued] = useState<Record<string, IssuedInvitation>>({});
  const [invitingEmail, setInvitingEmail] = useState<string | null>(null);

  const registeredCount = applications.filter((a) => a.status === "REGISTERED").length;
  const otherInvitations = Object.values(issued).filter(
    (invitation) => !applications.some((a) => a.email === invitation.email),
  );

  async function invite(target: string): Promise<string | null> {
    setInvitingEmail(target);
    try {
      const result = await inviteFounderAction({ email: target });
      if (!result.ok) return result.error;
      setIssued((current) => ({
        ...current,
        [result.email]: { email: result.email, code: result.code },
      }));
      router.refresh();
      return null;
    } catch {
      return "No pudimos crear el código. Revisa tu conexión e intenta de nuevo.";
    } finally {
      setInvitingEmail(null);
    }
  }

  async function handleInviteOther(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const error = await invite(email);
    setEmailError(error ?? undefined);
    if (!error) setEmail("");
  }

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-medium tracking-[-0.02em] text-[var(--ink-primary)]">
          Solicitudes de Socios Fundadores
        </h1>
        <p className="text-sm text-[var(--ink-secondary)]">
          {registeredCount} de {FOUNDER_PLACES} lugares con cuenta creada
        </p>
      </header>

      {applications.length === 0 ? (
        <EmptyState
          title="Todavía no hay solicitudes"
          description="Aquí aparecerán los restaurantes que llenen el formulario de Socios Fundadores."
        />
      ) : (
        <ul className="flex flex-col gap-4">
          {applications.map((application) => (
            <FounderApplicationCard
              key={application.id}
              application={application}
              invitation={issued[application.email]}
              inviting={invitingEmail === application.email}
              onInvite={async () => {
                const error = await invite(application.email);
                if (error) toast.error(error);
              }}
            />
          ))}
        </ul>
      )}

      <GlassPanel plane={2} radius="sheet" className="flex flex-col gap-4 p-5">
        <h2 className="text-lg font-medium text-[var(--ink-primary)]">
          Invitar a alguien sin solicitud
        </h2>
        <form
          onSubmit={handleInviteOther}
          noValidate
          className="flex flex-col gap-3 sm:flex-row sm:items-start"
        >
          <FormField label="Correo electrónico" error={emailError} className="flex-1">
            <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
          </FormField>
          <Button
            type="submit"
            variant="glass"
            className="sm:mt-5.5"
            loading={invitingEmail !== null && invitingEmail === email}
          >
            Crear código
          </Button>
        </form>
        {otherInvitations.map((invitation) => (
          <InvitationReady key={invitation.email} invitation={invitation} />
        ))}
      </GlassPanel>
    </>
  );
}
