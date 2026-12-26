"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input, type InputProps } from "@dolphin/ui";
import { useShyMascot } from "./water/shyness";

/** Password field with a button to reveal what was typed. The mascot looks away meanwhile. */
export function PasswordInput(props: Omit<InputProps, "type" | "className">) {
  const [visible, setVisible] = useState(false);
  const { typing, done } = useShyMascot();
  const Icon = visible ? EyeOff : Eye;

  return (
    <div className="relative">
      <Input
        {...props}
        type={visible ? "text" : "password"}
        className="pr-12"
        onChange={(event) => {
          props.onChange?.(event);
          if (event.target.value) typing();
          else done();
        }}
        onKeyDown={(event) => {
          props.onKeyDown?.(event);
          if (event.key === "Enter") done();
        }}
        onBlur={(event) => {
          props.onBlur?.(event);
          done();
        }}
      />
      <button
        type="button"
        aria-label={visible ? "Ocultar lo que escribí" : "Mostrar lo que escribí"}
        aria-pressed={visible}
        onClick={() => setVisible((current) => !current)}
        disabled={props.disabled}
        className="spatial-focus-ring absolute inset-y-0 right-0 inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] disabled:opacity-50"
      >
        <Icon className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
      </button>
    </div>
  );
}
