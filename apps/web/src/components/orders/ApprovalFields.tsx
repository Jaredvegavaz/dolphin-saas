"use client";

import { FormField, Input, cn } from "@dolphin/ui";

/** Why, and the manager's PIN when the person cannot decide alone. */
export function ApprovalFields({
  reason,
  onReasonChange,
  suggestions,
  needsPin,
  pin,
  onPinChange,
}: {
  reason: string;
  onReasonChange: (reason: string) => void;
  /** Common answers, so nobody has to type in the rush. */
  suggestions: readonly string[];
  needsPin: boolean;
  pin: string;
  onPinChange: (pin: string) => void;
}) {
  return (
    <>
      <div className="flex flex-col gap-2">
        <div role="group" aria-label="Motivos comunes" className="flex flex-wrap gap-2">
          {suggestions.map((suggestion) => {
            const selected = reason === suggestion;
            return (
              <button
                key={suggestion}
                type="button"
                aria-pressed={selected}
                onClick={() => onReasonChange(selected ? "" : suggestion)}
                className={cn(
                  "spatial-focus-ring inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-control)] border px-3 text-sm font-medium",
                  selected
                    ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)] text-[var(--ink-primary)]"
                    : "border-[var(--border-subtle)] bg-[var(--glass-plane-2)] text-[var(--ink-secondary)]",
                )}
              >
                {suggestion}
              </button>
            );
          })}
        </div>
        <FormField label="Motivo" required>
          <Input
            value={reason}
            maxLength={200}
            onChange={(event) => onReasonChange(event.target.value)}
            placeholder="Elige uno o escríbelo"
          />
        </FormField>
      </div>
      {needsPin ? (
        <FormField
          label="PIN de un gerente"
          required
          hint="Pide que lo ponga aquí. Queda registrado quién autorizó."
        >
          <Input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            maxLength={8}
            value={pin}
            onChange={(event) => onPinChange(event.target.value.replace(/\D/g, ""))}
          />
        </FormField>
      ) : null}
    </>
  );
}
