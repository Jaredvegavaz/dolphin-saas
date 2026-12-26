"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import {
  Button,
  FormField,
  Input,
  PinPad,
  toast,
} from "@dolphin/ui";
import { loginWithEmployeePinAction } from "@/actions/staff-auth";
import type { DemoAccountPreset } from "@/lib/demo-auth";
import { esMxMessages } from "@/lib/i18n";
import { staffPinLoginSchema } from "@/schemas/staff-auth";
import { useShyMascot } from "./water/shyness";

const LAST_RESTAURANT_CODE_KEY = "dolphin:last-restaurant-code";
const subscribeNoop = () => () => {};

function readSavedRestaurantCode(): string {
  try {
    return window.localStorage.getItem(LAST_RESTAURANT_CODE_KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

export interface StaffPinLoginFormProps {
  fixedSlug?: string;
  restaurantName?: string;
  demoPresets?: readonly DemoAccountPreset[];
}

export function StaffPinLoginForm({
  fixedSlug,
  demoPresets = [],
}: StaffPinLoginFormProps) {
  const router = useRouter();
  const { typing, done } = useShyMascot();
  const savedRestaurantCode = useSyncExternalStore(
    subscribeNoop,
    readSavedRestaurantCode,
    () => "",
  );
  const [restaurantCodeDraft, setRestaurantCodeDraft] = useState<string | null>(
    null,
  );
  const [pin, setPin] = useState("");
  const [codeError, setCodeError] = useState<string | undefined>();
  const [pinError, setPinError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  const restaurantCode =
    fixedSlug ?? restaurantCodeDraft ?? savedRestaurantCode;

  async function submitPin(nextCode: string, nextPin: string) {
    const parsed = staffPinLoginSchema.safeParse({
      restaurantCode: fixedSlug ?? nextCode,
      pin: nextPin,
    });

    if (!parsed.success) {
      let nextCodeErr: string | undefined;
      let nextPinErr: string | undefined;
      for (const issue of parsed.error.issues) {
        if (issue.path[0] === "restaurantCode") nextCodeErr = issue.message;
        if (issue.path[0] === "pin") nextPinErr = issue.message;
      }
      setCodeError(nextCodeErr);
      setPinError(nextPinErr);
      return;
    }

    setCodeError(undefined);
    setPinError(undefined);
    setSubmitting(true);

    try {
      const result = await loginWithEmployeePinAction(parsed.data);
      if (!result.ok) {
        setPinError(result.error);
        setPin("");
        setSubmitting(false);
        return;
      }

      if (!fixedSlug) {
        try {
          window.localStorage.setItem(
            LAST_RESTAURANT_CODE_KEY,
            parsed.data.restaurantCode,
          );
        } catch {
          // Ignore storage write errors.
        }
      }

      toast.success(`Bienvenido, ${result.employeeName}`);
      router.push(result.redirectTo);
      router.refresh();
    } catch {
      setPinError("No pudimos validar tu PIN. Intenta de nuevo.");
      setPin("");
      setSubmitting(false);
    }
  }

  const staffDemoPresets = demoPresets.filter((preset) => Boolean(preset.pin));

  if (fixedSlug) {
    return (
      <PinPad
        value={pin}
        onValueChange={(next) => {
          setPin(next);
          if (pinError) setPinError(undefined);
        }}
        onComplete={(completedPin) => void submitPin(fixedSlug, completedPin)}
        minLength={4}
        maxLength={6}
        loading={submitting}
        error={pinError}
        submitLabel="Entrar con PIN"
        clearLabel={esMxMessages.pinPad.clear}
        backspaceLabel={esMxMessages.pinPad.backspace}
        className="max-w-none"
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <FormField
        label="Código de restaurante"
        hint="Pídelo a tu gerente (se guarda en este dispositivo)"
        error={codeError}
        required
      >
        <Input
          type="text"
          name="restaurantCode"
          autoComplete="organization"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="ej. casa-marea-demo"
          value={restaurantCode}
          onChange={(event) => {
            setRestaurantCodeDraft(event.target.value);
            if (codeError) setCodeError(undefined);
          }}
          disabled={submitting}
        />
      </FormField>

      <PinPad
        value={pin}
        onValueChange={(next) => {
          setPin(next);
          if (next) typing();
          else done();
          if (pinError) setPinError(undefined);
        }}
        onComplete={(completedPin) => {
          done();
          void submitPin(restaurantCode, completedPin);
        }}
        minLength={4}
        maxLength={6}
        loading={submitting}
        error={pinError}
        submitLabel="Entrar con PIN"
        clearLabel={esMxMessages.pinPad.clear}
        backspaceLabel={esMxMessages.pinPad.backspace}
        className="max-w-none p-0 bg-transparent! shadow-none! [backdrop-filter:none]! [-webkit-backdrop-filter:none]! rounded-none!"
      />

      {staffDemoPresets.length > 0 ? (
        <div className="flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-4">
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--ink-secondary)]">
            <KeyRound
              className="h-4 w-4 shrink-0 text-[var(--ink-secondary)]"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <span>Acceso demo · casa-marea-demo</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {staffDemoPresets.map((preset) => (
              <Button
                key={preset.email}
                type="button"
                variant="glass"
                size="sm"
                shape="control"
                disabled={submitting}
                onClick={() => {
                  if (!preset.pin) return;
                  setRestaurantCodeDraft("casa-marea-demo");
                  setPin(preset.pin);
                  void submitPin("casa-marea-demo", preset.pin);
                }}
                className="justify-between text-left"
              >
                <span className="truncate text-xs font-medium">
                  {preset.name}
                </span>
                <span className="tabular-nums text-xs text-[var(--ink-secondary)]">
                  {preset.roleLabel} · {preset.pin}
                </span>
              </Button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
