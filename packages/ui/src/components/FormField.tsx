"use client";

import * as React from "react";
import { cn } from "../lib/cn";
import { Label } from "./Label";

export interface FormFieldContextValue {
  id: string;
  errorId?: string;
  hintId?: string;
  describedBy?: string;
  invalid: boolean;
  required: boolean;
}

const FormFieldContext = React.createContext<FormFieldContextValue | null>(
  null,
);

/** Returns the enclosing FormField accessibility metadata, or null outside one. */
export function useFormFieldContext(): FormFieldContextValue | null {
  return React.useContext(FormFieldContext);
}

export interface FormFieldProps {
  /** Visible field label text. */
  label: string;
  /** Optional explicit id linking label and control; defaults to useId(). */
  htmlFor?: string;
  /** Validation error message rendered in a live alert region. */
  error?: string;
  /** Secondary helper copy shown below the control. */
  hint?: string;
  /** Marks the field as required both visually and for assistive tech. */
  required?: boolean;
  /** Control element or subtree; single element controls receive wired ARIA props. */
  children: React.ReactElement | React.ReactNode;
  className?: string;
}

interface WireableControlProps {
  id?: string;
  "aria-invalid"?: boolean | "true" | "false";
  "aria-describedby"?: string;
  required?: boolean;
}

const NON_CONTROL_TAGS = new Set(["div", "span", "p", "section", "fieldset"]);

function mergeDescribedBy(
  existing: string | undefined,
  fieldDescribedBy: string | undefined,
): string | undefined {
  const parts = [existing, fieldDescribedBy].filter(
    (value): value is string => Boolean(value && value.trim().length > 0),
  );
  if (parts.length === 0) return undefined;
  return Array.from(new Set(parts.join(" ").split(/\s+/))).join(" ");
}

/** Accessible form field wrapper wiring label, hint, and error alert semantics. */
export function FormField({
  label,
  htmlFor,
  error,
  hint,
  required = false,
  children,
  className,
}: FormFieldProps): React.ReactElement {
  const generatedId = React.useId();
  const id = htmlFor ?? generatedId;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  const invalid = Boolean(error);

  const contextValue = React.useMemo<FormFieldContextValue>(
    () => ({
      id,
      errorId,
      hintId,
      describedBy,
      invalid,
      required,
    }),
    [id, errorId, hintId, describedBy, invalid, required],
  );

  let renderedChild = children;
  if (React.isValidElement<WireableControlProps>(children)) {
    const isFragment = children.type === React.Fragment;
    const isContainerTag =
      typeof children.type === "string" && NON_CONTROL_TAGS.has(children.type);

    if (!isFragment && !isContainerTag) {
      const childProps = children.props;
      renderedChild = React.cloneElement(children, {
        id: childProps.id ?? id,
        "aria-invalid":
          childProps["aria-invalid"] ?? (invalid ? true : undefined),
        "aria-describedby": mergeDescribedBy(
          childProps["aria-describedby"],
          describedBy,
        ),
        required: childProps.required ?? (required ? true : undefined),
      });
    }
  }

  return (
    <FormFieldContext.Provider value={contextValue}>
      <div className={cn("flex flex-col gap-2", className)}>
        <Label htmlFor={id} className="flex items-center gap-1">
          <span>{label}</span>
          {required ? (
            <>
              <span
                className="text-[var(--status-danger)]"
                aria-hidden="true"
              >
                *
              </span>
              <span className="sr-only">(requerido)</span>
            </>
          ) : null}
        </Label>

        {renderedChild}

        {hint ? (
          <p id={hintId} className="text-xs text-[var(--ink-secondary)]">
            {hint}
          </p>
        ) : null}

        {error ? (
          <p
            id={errorId}
            role="alert"
            aria-live="polite"
            className="text-xs font-medium text-[var(--status-danger)]"
          >
            {error}
          </p>
        ) : null}
      </div>
    </FormFieldContext.Provider>
  );
}
