"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import {
  Button,
  FormField,
  Input,
  toast,
} from "@dolphin/ui";
import { signInWithEmailAction } from "@/actions/auth";
import type { DemoAccountPreset } from "@/lib/demo-auth";
import { esMxMessages } from "@/lib/i18n";
import { loginSchema } from "@/schemas/auth";
import { AccessTitle } from "./AccessTitle";
import { PasswordInput } from "./PasswordInput";
import { StaffPinLoginForm } from "./StaffPinLoginForm";

export interface LoginFormProps {
  demoPresets?: readonly DemoAccountPreset[];
  demoPassword?: string;
}

type LoginMode = "owner" | "staff";

const LINK_CLASS =
  "spatial-focus-ring inline-flex min-h-11 items-center rounded-[var(--radius-control)] px-1 font-medium text-[var(--accent-secondary)] hover:underline";

export function LoginForm({
  demoPresets = [],
  demoPassword,
}: LoginFormProps) {
  const router = useRouter();
  const [mode, setMode] = useState<LoginMode>("owner");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [submitting, setSubmitting] = useState(false);

  async function submitCredentials(nextEmail: string, nextPassword: string) {
    const parsed = loginSchema.safeParse({
      email: nextEmail,
      password: nextPassword,
    });
    if (!parsed.success) {
      const nextErrors: { email?: string; password?: string } = {};
      for (const issue of parsed.error.issues) {
        if (issue.path[0] === "email") nextErrors.email = issue.message;
        if (issue.path[0] === "password") nextErrors.password = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const result = await signInWithEmailAction(parsed.data);
      if (!result.ok) {
        toast.error(result.error);
        setSubmitting(false);
        return;
      }

      toast.success("Sesión iniciada");
      router.push(result.redirectTo);
      router.refresh();
    } catch {
      toast.error("No pudimos iniciar sesión. Intenta de nuevo.");
      setSubmitting(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submitCredentials(email, password);
  }

  async function handleDemoLogin(presetEmail: string) {
    if (!demoPassword) return;
    setEmail(presetEmail);
    setPassword(demoPassword);
    await submitCredentials(presetEmail, demoPassword);
  }

  if (mode === "staff") {
    return (
      <>
        <AccessTitle title="Entra con tu PIN" subtitle="Para cajeros, meseros y cocina." />
        <StaffPinLoginForm demoPresets={demoPresets} />
        <Button type="button" variant="ghost" onClick={() => setMode("owner")}>
          Soy dueño o gerente, tengo correo
        </Button>
      </>
    );
  }

  return (
    <>
      <AccessTitle title="Entra a tu restaurante" subtitle="Para dueños y gerentes." />

            <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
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
                error={fieldErrors.password}
                required
              >
                <PasswordInput
                  name="password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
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
                {esMxMessages.auth.submitLogin}
              </Button>
            </form>

            <Button type="button" variant="glass" size="lg" onClick={() => setMode("staff")}>
              <KeyRound className="h-5 w-5" aria-hidden="true" />
              Soy del equipo, tengo PIN
            </Button>

            <div className="flex flex-col border-t border-[var(--border-subtle)] pt-3 text-sm">
              <p className="flex items-center justify-between gap-2 text-[var(--ink-secondary)]">
                {esMxMessages.auth.noAccount}
                <Link href="/socios-fundadores" className={LINK_CLASS}>
                  Solicitar un lugar
                </Link>
              </p>
              <p className="flex items-center justify-between gap-2 text-[var(--ink-secondary)]">
                ¿Ya te invitamos?
                <Link href="/registro" className={LINK_CLASS}>
                  {esMxMessages.auth.register}
                </Link>
              </p>
            </div>

            {demoPresets.length > 0 && demoPassword ? (
              <div className="flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-4">
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--ink-secondary)]">
                  <KeyRound
                    className="h-4 w-4 shrink-0 text-[var(--ink-secondary)]"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                  <span>Acceso demo · Casa Marea Demo</span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {demoPresets.map((preset) => (
                    <Button
                      key={preset.email}
                      type="button"
                      variant="glass"
                      size="sm"
                      shape="control"
                      disabled={submitting}
                      onClick={() => handleDemoLogin(preset.email)}
                      className="justify-between text-left"
                    >
                      <span className="truncate text-xs font-medium">
                        {preset.name}
                      </span>
                      <span className="text-xs text-[var(--ink-secondary)]">
                        {preset.roleLabel}
                      </span>
                    </Button>
                  ))}
                </div>
              </div>
            ) : null}
    </>
  );
}
