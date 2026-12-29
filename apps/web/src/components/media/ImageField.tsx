"use client";

import { useId, useRef, useState, type ChangeEvent } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { Button, cn, toast } from "@dolphin/ui";
import { uploadImageAction } from "@/actions/images";
import { shrinkImage } from "./shrink-image";

const SHAPES = {
  logo: { maxSide: 512, keepTransparency: true, frame: "h-20 w-20", fit: "object-contain" },
  cover: { maxSide: 1600, keepTransparency: false, frame: "aspect-[5/2] w-full max-w-md", fit: "object-cover" },
  dish: { maxSide: 1000, keepTransparency: false, frame: "aspect-[4/3] w-40", fit: "object-cover" },
} as const;

/** Chooses a photo from the phone or the computer, reduces it and saves it. */
export function ImageField({
  label,
  hint,
  shape,
  value,
  disabled = false,
  onChange,
}: {
  label: string;
  hint?: string;
  shape: keyof typeof SHAPES;
  value: string | null;
  disabled?: boolean;
  onChange: (url: string | null) => void;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const { maxSide, keepTransparency, frame, fit } = SHAPES[shape];

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // The same photo can be chosen again after removing it.
    event.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.set("file", await shrinkImage(file, { maxSide, keepTransparency }));
      const result = await uploadImageAction(formData);
      if (result.ok) onChange(result.data.url);
      else toast.error(result.error);
    } catch {
      toast.error("No pudimos usar esa foto. Prueba con otra.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={inputId} className="text-sm font-medium text-[var(--ink-primary)]">
        {label}
      </label>
      {value ? (
        // eslint-disable-next-line @next/next/no-img-element -- already reduced, served with a long cache
        <img
          src={value}
          alt=""
          className={cn(
            "rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)]",
            frame,
            fit,
          )}
        />
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="glass"
          loading={uploading}
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
        >
          <ImagePlus className="h-4 w-4" aria-hidden="true" />
          <span>{value ? "Cambiar" : "Subir foto"}</span>
        </Button>
        {value ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled || uploading}
            onClick={() => onChange(null)}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>Quitar</span>
          </Button>
        ) : null}
      </div>
      {hint ? <p className="text-xs text-[var(--ink-secondary)]">{hint}</p> : null}
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/*"
        tabIndex={-1}
        className="sr-only"
        disabled={disabled || uploading}
        onChange={(event) => void handleFile(event)}
      />
    </div>
  );
}
