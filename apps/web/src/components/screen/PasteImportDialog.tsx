"use client";

import { useMemo, useState } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormField,
  Textarea,
} from "@dolphin/ui";
import { FormError } from "./FormError";
import { NO_ANSWER_TEXT } from "@/lib/action-failure";

export interface PastePreview<Payload> {
  rows: { id: string; title: string; detail: string; amount?: string }[];
  /** What will be left out and why. */
  problems: string[];
  payload: Payload;
}

interface PasteImportProps<Payload> {
  title: string;
  description: string;
  fieldLabel: string;
  example: string;
  read: (text: string) => PastePreview<Payload>;
  saveLabel: (count: number) => string;
  /** Returns what went wrong, or null when it was saved. */
  onSave: (payload: Payload) => Promise<string | null>;
  onClose: () => void;
}

/** Paste a table from Excel, see what Dolphin understood, and only then save it. */
export function PasteImportDialog<Payload>({
  open,
  ...props
}: PasteImportProps<Payload> & { open: boolean }) {
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : props.onClose())}>
      <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
        <PasteForm {...props} />
      </DialogContent>
    </Dialog>
  );
}

function PasteForm<Payload>({
  title,
  description,
  fieldLabel,
  example,
  read,
  saveLabel,
  onSave,
  onClose,
}: PasteImportProps<Payload>) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const preview = useMemo(() => read(text), [read, text]);
  const count = preview.rows.length;

  async function save() {
    setSaving(true);
    setError(null);
    try {
      setError(await onSave(preview.payload));
    } catch {
      setError(NO_ANSWER_TEXT);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <div className="mt-4 flex flex-col gap-4">
        <FormField label={fieldLabel} htmlFor="paste-import">
          <Textarea
            id="paste-import"
            rows={text ? 6 : 8}
            value={text}
            placeholder={example}
            disabled={saving}
            onChange={(event) => setText(event.target.value)}
          />
        </FormField>

        {preview.problems.length > 0 ? (
          <div className="rounded-[var(--radius-control)] bg-[var(--status-warning-soft)] px-3 py-2 text-sm text-[var(--ink-primary)]">
            <p className="font-semibold">Esto no se va a agregar</p>
            <ul className="mt-1 flex max-h-40 flex-col gap-1 overflow-y-auto">
              {preview.problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {count > 0 ? (
          <div className="flex flex-col gap-1">
            <p className="text-sm font-semibold text-[var(--ink-primary)]">Así va a quedar</p>
            <ul
              tabIndex={0}
              aria-label="Así va a quedar"
              className="spatial-focus-ring max-h-72 divide-y divide-[var(--border-subtle)] overflow-y-auto"
            >
              {preview.rows.map((row) => (
                <li key={row.id} className="flex items-baseline justify-between gap-3 py-2">
                  <span className="min-w-0 break-words text-[var(--ink-primary)]">
                    {row.title}
                    {row.detail ? (
                      <span className="block text-sm text-[var(--ink-muted)]">{row.detail}</span>
                    ) : null}
                  </span>
                  {row.amount ? <span className="tabular-nums">{row.amount}</span> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <FormError message={error} />
      </div>
      <DialogFooter>
        <Button type="button" variant="ghost" disabled={saving} onClick={onClose}>
          Cancelar
        </Button>
        <Button
          type="button"
          variant="primary"
          loading={saving}
          disabled={count === 0}
          onClick={() => void save()}
        >
          {count > 0 ? saveLabel(count) : "Agregar"}
        </Button>
      </DialogFooter>
    </>
  );
}
