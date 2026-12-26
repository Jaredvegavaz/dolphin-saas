"use client";

import { Switch } from "@dolphin/ui";

/** A yes/no setting: the whole row can be tapped. */
export function SettingRow({
  label,
  description,
  checked,
  disabled,
  onCheckedChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2.5">
      <span className="flex flex-col gap-0.5">
        <span className="text-sm font-medium text-[var(--ink-primary)]">{label}</span>
        {description ? (
          <span className="text-xs text-[var(--ink-secondary)]">{description}</span>
        ) : null}
      </span>
      <Switch
        checked={checked}
        disabled={disabled}
        aria-label={label}
        onCheckedChange={onCheckedChange}
      />
    </label>
  );
}
