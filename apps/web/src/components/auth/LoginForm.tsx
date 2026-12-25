"use client";

import { useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, KeyRound, ShieldCheck } from "lucide-react";
import {
  Button,
  DolphinLogo,
  FormField,
  GlassPanel,
  Input,
  cn,
  toast,
} from "@dolphin/ui";
import { signInWithEmailAction } from "@/actions/auth";
import type { DemoAccountPreset } from "@/lib/demo-auth";
import { esMxMessages } from "@/lib/i18n";
import { loginSchema } from "@/schemas/auth";
import { StaffPinLoginForm } from "./StaffPinLoginForm";

export interface LoginFormProps {
  demoPresets?: readonly DemoAccountPreset[];
  demoPassword?: string;
}

type LoginMode = "owner" | "staff";

const LOGIN_MODE_TABS: ReadonlyArray<{
  id: LoginMode;
  label: string;
  icon: ReactNode;
}> = [
  {
    id: "owner",
    label: "Dueño / Admin",
    icon: <ShieldCheck className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />,
  },
  {
    id: "staff",
    label: "Soy empleado (PIN)",
    icon: <KeyRound className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />,
  },
];

export function LoginForm({
  demoPresets = [],
  demoPassword,
}: LoginFormProps) {
  const router = useRouter();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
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

  function handleModeKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    let nextIndex: number | undefined;
    if (event.key === "ArrowRight") {
      nextIndex = (index + 1) % LOGIN_MODE_TABS.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (index - 1 + LOGIN_MODE_TABS.length) % LOGIN_MODE_TABS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = LOGIN_MODE_TABS.length - 1;
    } else {
      return;
    }

    const nextTab = LOGIN_MODE_TABS[nextIndex];
    if (!nextTab) return;
    event.preventDefault();
    setMode(nextTab.id);
    tabRefs.current[nextIndex]?.focus();
  }

  return (
    <div className="flex w-full max-w-md flex-col">
      <GlassPanel plane={2} radius="sheet" className="flex flex-col gap-5 p-6 sm:p-8">
        <div className="flex flex-col gap-3">
          <Link
            href="/"
            className="spatial-focus-ring inline-flex w-fit rounded-[var(--radius-control)]"
          >
            <DolphinLogo size="md" />
          </Link>
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-medium tracking-[-0.02em] text-[var(--ink-primary)]">
              {esMxMessages.auth.login}
            </h1>
            <p className="text-sm text-[var(--ink-secondary)]">
              {mode === "owner"
                ? esMxMessages.auth.loginSubtitle
                : "Ingresa con el código de tu restaurante y tu PIN personal"}
            </p>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Modo de acceso"
          className="grid w-full grid-cols-2 gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1"
        >
          {LOGIN_MODE_TABS.map((tab, index) => {
            const isSelected = tab.id === mode;
            return (
              <button
                key={tab.id}
                ref={(node) => {
                  tabRefs.current[index] = node;
                }}
                type="button"
                role="tab"
                aria-selected={isSelected}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => setMode(tab.id)}
                onKeyDown={(event) => handleModeKeyDown(event, index)}
                className={cn(
                  "spatial-focus-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-control)] px-2.5 text-sm font-medium whitespace-nowrap select-none",
                  "transition-[background-color,color] duration-150 ease-[var(--ease-out)] motion-reduce:transition-none",
                  isSelected
                    ? "bg-[var(--accent-secondary)] text-[var(--accent-secondary-foreground)] shadow-[var(--elevation-1)]"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
                )}
              >
                <span className="shrink-0">{tab.icon}</span>
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {mode === "owner" ? (
          <>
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
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              </Button>
            </form>

            <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-4 text-sm">
              <span className="text-[var(--ink-secondary)]">
                {esMxMessages.auth.noAccount}
              </span>
              <Link
                href="/socios-fundadores"
                className="spatial-focus-ring rounded-[var(--radius-control)] px-2 py-1 font-medium text-[var(--accent-secondary)] hover:underline"
              >
                Solicitar un lugar
              </Link>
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
        ) : (
          <StaffPinLoginForm demoPresets={demoPresets} />
        )}
      </GlassPanel>
    </div>
  );
}
