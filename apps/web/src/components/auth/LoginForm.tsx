"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, KeyRound } from "lucide-react";
import {
  Badge,
  Button,
  DolphinLogo,
  FormField,
  GlassPanel,
  Input,
  toast,
} from "@dolphin/ui";
import { signInWithEmailAction } from "@/actions/auth";
import { esMxMessages } from "@/lib/i18n";
import type { DemoAccountPreset } from "@/lib/demo-auth";
import { loginSchema } from "@/schemas/auth";

export interface LoginFormProps {
  demoPresets?: readonly DemoAccountPreset[];
  demoPassword?: string;
}

export function LoginForm({
  demoPresets = [],
  demoPassword,
}: LoginFormProps) {
  const router = useRouter();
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

  return (
    <div className="flex w-full max-w-md flex-col gap-5">
      <GlassPanel plane={2} radius="sheet" className="flex flex-col gap-6 p-6 sm:p-8">
        <div className="flex flex-col gap-3">
          <Link
            href="/"
            className="spatial-focus-ring inline-flex w-fit rounded-[var(--radius-control)]"
          >
            <DolphinLogo size="md" />
          </Link>
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
              {esMxMessages.auth.login}
            </h1>
            <p className="text-sm text-[var(--ink-secondary)]">
              {esMxMessages.auth.loginSubtitle}
            </p>
          </div>
        </div>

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
            <Input
              type="password"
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
            <span>{esMxMessages.auth.submitLogin}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </form>

        <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-4 text-sm">
          <span className="text-[var(--ink-secondary)]">
            {esMxMessages.auth.noAccount}
          </span>
          <Link
            href="/registro"
            className="spatial-focus-ring rounded-[var(--radius-control)] px-2 py-1 font-medium text-[var(--accent-secondary)] hover:underline"
          >
            Crear restaurante
          </Link>
        </div>
      </GlassPanel>

      {demoPresets.length > 0 && demoPassword ? (
        <GlassPanel plane={1} radius="card" className="flex flex-col gap-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-primary)]">
              <KeyRound
                className="h-4 w-4 text-[var(--accent-secondary)]"
                aria-hidden="true"
              />
              <span>Acceso demo · Casa Marea Demo</span>
            </div>
            <Badge variant="occupied" size="sm">
              Desarrollo
            </Badge>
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
                <span className="truncate text-xs font-semibold">
                  {preset.name}
                </span>
                <span className="text-[11px] text-[var(--ink-secondary)]">
                  {preset.roleLabel}
                </span>
              </Button>
            ))}
          </div>
        </GlassPanel>
      ) : null}
    </div>
  );
}
