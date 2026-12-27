"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Copy, ExternalLink, Pencil } from "lucide-react";
import { Button, FormField, Input, toast } from "@dolphin/ui";
import {
  changeStorefrontSlugAction,
  checkStorefrontSlugAction,
} from "@/actions/storefront-brand-actions";
import { FormError } from "@/components/screen/FormError";
import { useSettingsSave } from "@/components/settings/useSettingsSave";
import { finishSlug, SLUG_MAX, toSlug } from "@/lib/storefront/slug";
import { useOrigin } from "@/lib/use-origin";
import type { AdminStorefrontConfigDto } from "./types";

const CHECK_DELAY_MS = 400;
const MIN_SLUG = 2;

type Availability = { slug: string; available: boolean; message: string };

/** The address of the page: see it, share it and choose how it ends. */
export function StorefrontLinkField({
  config,
  isLive,
  canManage,
  onSaved,
}: {
  config: AdminStorefrontConfigDto;
  isLive: boolean;
  canManage: boolean;
  onSaved: (next: AdminStorefrontConfigDto) => void;
}) {
  const origin = useOrigin();
  const { saving, error, save } = useSettingsSave();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(config.slug);
  const [checked, setChecked] = useState<Availability | null>(null);

  const prefix = `${origin.replace(/^https?:\/\//, "")}/r/`;
  const path = `/r/${config.slug}`;
  const slug = finishSlug(draft);
  const isNew = slug !== config.slug && slug.length >= MIN_SLUG;
  const result = checked?.slug === slug ? checked : null;

  useEffect(() => {
    if (!editing || !isNew) return;
    let current = true;
    const timer = setTimeout(async () => {
      const answer = await checkStorefrontSlugAction(slug).catch(() => null);
      if (!current || !answer) return;
      setChecked(
        answer.ok
          ? {
              slug,
              available: answer.data.available,
              message: answer.data.available ? "Está libre" : "Ya está ocupado, prueba con otro",
            }
          : { slug, available: false, message: answer.error },
      );
    }, CHECK_DELAY_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [editing, isNew, slug]);

  function close() {
    setEditing(false);
    setDraft(config.slug);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!isNew) {
      close();
      return;
    }
    void save(async () => {
      const answer = await changeStorefrontSlugAction(slug);
      if (!answer.ok) return answer;
      onSaved(answer.data.storefront);
      setDraft(answer.data.storefront.slug);
      setEditing(false);
      return { ok: true };
    }, "Enlace cambiado");
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${origin}${path}`);
      toast.success("Enlace copiado");
    } catch {
      toast.error("No pudimos copiar el enlace");
    }
  }

  if (editing) {
    return (
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
        <FormField
          label="Enlace de tu página"
          htmlFor="cfg-slug"
          hint="El enlace anterior y los códigos QR que ya imprimiste siguen funcionando."
        >
          <div className="flex flex-col gap-1.5">
            <span className="text-sm break-all text-[var(--ink-secondary)]">{prefix}</span>
            <Input
              id="cfg-slug"
              value={draft}
              maxLength={SLUG_MAX}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              disabled={saving}
              onChange={(event) => setDraft(toSlug(event.target.value))}
            />
          </div>
        </FormField>
        <p
          role="status"
          className={
            result && !result.available
              ? "text-sm font-medium text-[var(--status-danger)]"
              : "text-sm font-medium text-[var(--status-available)]"
          }
        >
          {isNew ? (result?.message ?? "") : ""}
        </p>
        <FormError message={error} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary" size="sm" loading={saving} disabled={result?.available === false}>
            Guardar enlace
          </Button>
          <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={close}>
            Cancelar
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm text-[var(--ink-secondary)]">Enlace de tu página</span>
      <p className="text-base font-medium break-all text-[var(--ink-primary)]">
        {prefix}
        {config.slug}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {canManage ? (
          <Button type="button" variant="glass" size="sm" onClick={() => setEditing(true)}>
            <Pencil className="h-4 w-4" aria-hidden="true" />
            <span>Cambiar</span>
          </Button>
        ) : null}
        {isLive ? (
          <>
            <Button type="button" variant="glass" size="sm" onClick={() => void copyLink()}>
              <Copy className="h-4 w-4" aria-hidden="true" />
              <span>Copiar</span>
            </Button>
            <Button asChild variant="glass" size="sm">
              <Link href={path} target="_blank" rel="noreferrer">
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                <span>Ver</span>
              </Link>
            </Button>
          </>
        ) : null}
      </div>
    </div>
  );
}
