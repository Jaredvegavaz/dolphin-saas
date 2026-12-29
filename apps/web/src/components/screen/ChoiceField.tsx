"use client";

import { cn } from "@dolphin/ui";

export interface Choice<T extends string> {
  value: T;
  title: string;
  description: string;
}

/** One answer out of a few. Only the chosen one explains itself, so the list stays short. */
export function ChoiceField<T extends string>({
  name,
  legend,
  choices,
  value,
  disabled,
  onChange,
}: {
  name: string;
  legend: string;
  choices: readonly Choice<T>[];
  value: T;
  disabled: boolean;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium text-[var(--ink-primary)]">{legend}</legend>
      {choices.map((choice) => (
        <label
          key={choice.value}
          className={cn(
            "flex min-h-11 cursor-pointer items-start gap-3 rounded-[var(--radius-control)] border px-3.5 py-2.5",
            "focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--accent-secondary)]",
            value === choice.value
              ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)]"
              : "border-[var(--border-subtle)] bg-[var(--surface-subtle)]",
          )}
        >
          <input
            type="radio"
            name={name}
            value={choice.value}
            checked={value === choice.value}
            disabled={disabled}
            onChange={() => onChange(choice.value)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent-secondary)]"
          />
          <span className="flex flex-col gap-0.5">
            <span className="text-sm font-medium text-[var(--ink-primary)]">{choice.title}</span>
            {value === choice.value ? (
              <span className="text-sm text-[var(--ink-secondary)]">{choice.description}</span>
            ) : null}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
