"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Button,
  FormField,
  Input,
  toast,
} from "@dolphin/ui";
import { registerWithEmailAction } from "@/actions/auth";
import { esMxMessages } from "@/lib/i18n";
import { registerSchema } from "@/schemas/auth";
import { AccessTitle } from "./AccessTitle";
import { PasswordInput } from "./PasswordInput";

interface RegisterErrors {
  fullName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  invitationCode?: string;
}

const LINK_CLASS =
  "spatial-focus-ring inline-flex min-h-11 items-center rounded-[var(--radius-control)] px-1 font-medium text-[var(--accent-secondary)] hover:underline";

export function RegisterForm({
  initialCode,
  initialEmail,
}: {
  initialCode: string;
  initialEmail: string;
}) {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState(initialEmail);
  const [invitationCode, setInvitationCode] = useState(initialCode);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<RegisterErrors>({});
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = registerSchema.safeParse({
      fullName,
      email,
      password,
      confirmPassword,
      invitationCode,
    });

    if (!parsed.success) {
      const nextErrors: RegisterErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === "fullName") nextErrors.fullName = issue.message;
        if (key === "email") nextErrors.email = issue.message;
        if (key === "password") nextErrors.password = issue.message;
        if (key === "confirmPassword") nextErrors.confirmPassword = issue.message;
        if (key === "invitationCode") nextErrors.invitationCode = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const result = await registerWithEmailAction(parsed.data);
      if (!result.ok) {
        toast.error(result.error);
        setSubmitting(false);
        return;
      }

      toast.success("Cuenta creada. Configura tu restaurante.");
      router.push(result.redirectTo);
      router.refresh();
    } catch {
      toast.error("No pudimos crear tu cuenta. Intenta de nuevo.");
      setSubmitting(false);
    }
  }

  return (
    <>
      <AccessTitle
        title={esMxMessages.auth.register}
        subtitle="Es por invitación. Ten a la mano el código que te mandamos."
      />

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <FormField
          label="Código de invitación"
          error={fieldErrors.invitationCode}
          required
        >
          <Input
            type="text"
            name="invitationCode"
            autoComplete="off"
            autoCapitalize="characters"
            value={invitationCode}
            onChange={(event) => setInvitationCode(event.target.value)}
            disabled={submitting}
          />
        </FormField>

        <FormField
          label={esMxMessages.auth.fullName}
          error={fieldErrors.fullName}
          required
        >
          <Input
            type="text"
            name="fullName"
            autoComplete="name"
            placeholder="Ej. Ana García"
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            disabled={submitting}
          />
        </FormField>

        <FormField
          label={esMxMessages.auth.email}
          error={fieldErrors.email}
          required
        >
          <Input
            type="email"
            name="email"
            autoComplete="email"
            placeholder={esMxMessages.auth.emailPlaceholder}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={submitting}
          />
        </FormField>

        <FormField
          label={esMxMessages.auth.password}
          hint="Mínimo 8 caracteres"
          error={fieldErrors.password}
          required
        >
          <PasswordInput
            name="password"
            autoComplete="new-password"
            placeholder="••••••••"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={submitting}
          />
        </FormField>

        <FormField
          label={esMxMessages.auth.confirmPassword}
          error={fieldErrors.confirmPassword}
          required
        >
          <PasswordInput
            name="confirmPassword"
            autoComplete="new-password"
            placeholder="••••••••"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            disabled={submitting}
          />
        </FormField>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={submitting}
          className="mt-2 w-full"
        >
          {esMxMessages.auth.submitRegister}
        </Button>
      </form>

      <div className="flex flex-col border-t border-[var(--border-subtle)] pt-3 text-sm">
        <p className="flex items-center justify-between gap-2 text-[var(--ink-secondary)]">
          ¿No tienes código?
          <Link href="/socios-fundadores" className={LINK_CLASS}>
            Solicita tu lugar
          </Link>
        </p>
        <p className="flex items-center justify-between gap-2 text-[var(--ink-secondary)]">
          {esMxMessages.auth.hasAccount}
          <Link href="/login" className={LINK_CLASS}>
            {esMxMessages.auth.login}
          </Link>
        </p>
      </div>
    </>
  );
}
