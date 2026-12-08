"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import {
  Badge,
  Button,
  DolphinLogo,
  FormField,
  GlassPanel,
  Input,
  PinPad,
  toast,
} from "@dolphin/ui";
import { completeOnboardingAction } from "@/actions/onboarding";
import { esMxMessages, t } from "@/lib/i18n";
import {
  onboardingStep1Schema,
  onboardingStep2Schema,
  onboardingStep3Schema,
  slugifyRestaurant,
} from "@/schemas/onboarding";

export interface OnboardingWizardProps {
  userName: string;
}

type TaxZoneValue = "GENERAL_16" | "BORDER_8";

export function OnboardingWizard({ userName }: OnboardingWizardProps) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [restaurantName, setRestaurantName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);

  const [locationName, setLocationName] = useState("Sucursal Matriz");
  const [postalCode, setPostalCode] = useState("");
  const [taxZone, setTaxZone] = useState<TaxZoneValue>("GENERAL_16");
  const [address, setAddress] = useState("");

  const [managerPin, setManagerPin] = useState("");
  const [pinError, setPinError] = useState<string | undefined>();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  function handleRestaurantNameChange(value: string) {
    setRestaurantName(value);
    if (!slugEdited) {
      setSlug(slugifyRestaurant(value));
    }
  }

  function handleNextStep1() {
    const parsed = onboardingStep1Schema.safeParse({ restaurantName, slug });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "");
        if (key) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    setStep(2);
  }

  function handleNextStep2() {
    const parsed = onboardingStep2Schema.safeParse({
      locationName,
      postalCode,
      taxZone,
      address,
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "");
        if (key) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    setStep(3);
  }

  async function handleFinish(pinValue: string) {
    const step3 = onboardingStep3Schema.safeParse({ managerPin: pinValue });
    if (!step3.success) {
      setPinError(step3.error.issues[0]?.message ?? "PIN inválido");
      return;
    }

    setPinError(undefined);
    setSubmitting(true);

    try {
      const result = await completeOnboardingAction({
        restaurantName,
        slug,
        locationName,
        postalCode,
        taxZone,
        address,
        managerPin: pinValue,
      });

      if (!result.ok) {
        toast.error(result.error);
        if (result.error.toLowerCase().includes("identificador")) {
          setErrors({ slug: result.error });
          setStep(1);
        }
        setSubmitting(false);
        return;
      }

      toast.success("¡Restaurante listo para operar!");
      router.push(result.redirectTo);
      router.refresh();
    } catch {
      toast.error("No pudimos completar la configuración.");
      setSubmitting(false);
    }
  }

  const stepsMeta = [
    { num: 1 as const, label: esMxMessages.onboarding.stepRestaurant, icon: Building2 },
    { num: 2 as const, label: esMxMessages.onboarding.stepBranch, icon: MapPin },
    { num: 3 as const, label: "PIN de gerente", icon: ShieldCheck },
  ];

  return (
    <GlassPanel
      plane={2}
      radius="window"
      className="flex w-full max-w-2xl flex-col gap-6 p-6 sm:p-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <DolphinLogo size="md" />
        <Badge variant="occupied" size="md">
          {t("onboarding.stepProgress", { current: step, total: 3 })}
        </Badge>
      </div>

      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
          Hola, {userName} — configuremos tu restaurante
        </h1>
        <p className="text-sm text-[var(--ink-secondary)]">
          {esMxMessages.onboarding.welcomeSubtitle}
        </p>
      </div>

      <div className="grid grid-cols-3 gap-2" aria-label="Progreso de configuración">
        {stepsMeta.map((item) => {
          const Icon = item.icon;
          const isCurrent = item.num === step;
          const isDone = item.num < step;
          return (
            <div
              key={item.num}
              className={`flex min-h-11 items-center gap-2 rounded-[var(--radius-card)] border px-3 py-2 text-xs font-medium transition-colors duration-150 ${
                isCurrent
                  ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)] text-[var(--ink-primary)]"
                  : isDone
                    ? "border-[var(--border-subtle)] bg-[var(--status-available-soft)] text-[var(--ink-primary)]"
                    : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--ink-secondary)]"
              }`}
            >
              {isDone ? (
                <Check
                  className="h-4 w-4 shrink-0 text-[var(--status-available)]"
                  aria-hidden="true"
                />
              ) : (
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span className="truncate">{item.label}</span>
            </div>
          );
        })}
      </div>

      {step === 1 ? (
        <div className="flex flex-col gap-4">
          <FormField
            label={esMxMessages.onboarding.restaurantName}
            error={errors.restaurantName}
            required
          >
            <Input
              placeholder={esMxMessages.onboarding.restaurantNamePlaceholder}
              value={restaurantName}
              onChange={(event) => handleRestaurantNameChange(event.target.value)}
            />
          </FormField>

          <FormField
            label="Identificador de ruta"
            hint={`Vista previa de tienda y QR: /r/${slug || "tu-restaurante"}`}
            error={errors.slug}
            required
          >
            <Input
              placeholder="tacos-el-guero"
              value={slug}
              onChange={(event) => {
                setSlugEdited(true);
                setSlug(slugifyRestaurant(event.target.value));
              }}
            />
          </FormField>

          <div className="flex justify-end pt-2">
            <Button type="button" variant="primary" size="lg" onClick={handleNextStep1}>
              <span>{esMxMessages.common.next}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      ) : null}

      {step === 2 ? (
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label={esMxMessages.onboarding.branchName}
              error={errors.locationName}
              required
            >
              <Input
                placeholder={esMxMessages.onboarding.branchNamePlaceholder}
                value={locationName}
                onChange={(event) => setLocationName(event.target.value)}
              />
            </FormField>

            <FormField
              label="Código postal"
              error={errors.postalCode}
              required
            >
              <Input
                tabularNums
                inputMode="numeric"
                maxLength={5}
                placeholder="06700"
                value={postalCode}
                onChange={(event) =>
                  setPostalCode(event.target.value.replace(/\D/g, "").slice(0, 5))
                }
              />
            </FormField>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-[var(--ink-primary)]">
              Zona fiscal (IVA)
            </span>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setTaxZone("GENERAL_16")}
                className={`spatial-focus-ring flex min-h-14 cursor-pointer flex-col items-start gap-1 rounded-[var(--radius-card)] border p-4 text-left transition-[transform,background-color,border-color] duration-150 ${
                  taxZone === "GENERAL_16"
                    ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)]"
                    : "border-[var(--border-subtle)] bg-[var(--glass-plane-1)]"
                }`}
              >
                <span className="text-sm font-semibold text-[var(--ink-primary)]">
                  General · IVA 16%
                </span>
                <span className="text-xs text-[var(--ink-secondary)]">
                  Resto de la República Mexicana
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTaxZone("BORDER_8")}
                className={`spatial-focus-ring flex min-h-14 cursor-pointer flex-col items-start gap-1 rounded-[var(--radius-card)] border p-4 text-left transition-[transform,background-color,border-color] duration-150 ${
                  taxZone === "BORDER_8"
                    ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)]"
                    : "border-[var(--border-subtle)] bg-[var(--glass-plane-1)]"
                }`}
              >
                <span className="text-sm font-semibold text-[var(--ink-primary)]">
                  Frontera · IVA 8%
                </span>
                <span className="text-xs text-[var(--ink-secondary)]">
                  Estímulo Región Fronteriza Norte y Sur
                </span>
              </button>
            </div>
          </div>

          <FormField
            label={`${esMxMessages.onboarding.branchAddress} (${esMxMessages.common.optional})`}
            error={errors.address}
          >
            <Input
              placeholder={esMxMessages.onboarding.branchAddressPlaceholder}
              value={address}
              onChange={(event) => setAddress(event.target.value)}
            />
          </FormField>

          <div className="flex items-center justify-between gap-3 pt-2">
            <Button
              type="button"
              variant="glass"
              size="lg"
              onClick={() => setStep(1)}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{esMxMessages.common.back}</span>
            </Button>
            <Button type="button" variant="primary" size="lg" onClick={handleNextStep2}>
              <span>{esMxMessages.common.next}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      ) : null}

      {step === 3 ? (
        <div className="flex flex-col items-center gap-5">
          <PinPad
            title="Define tu PIN de gerente"
            subtitle="Elige de 4 a 6 dígitos para desbloquear terminales rápidamente"
            value={managerPin}
            onValueChange={(next) => {
              setManagerPin(next);
              if (pinError) setPinError(undefined);
            }}
            onComplete={handleFinish}
            loading={submitting}
            error={pinError}
            submitLabel={esMxMessages.onboarding.finishSetup}
            clearLabel={esMxMessages.pinPad.clear}
            backspaceLabel={esMxMessages.pinPad.backspace}
          />

          <Button
            type="button"
            variant="ghost"
            size="md"
            disabled={submitting}
            onClick={() => setStep(2)}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{esMxMessages.common.back}</span>
          </Button>
        </div>
      ) : null}
    </GlassPanel>
  );
}
