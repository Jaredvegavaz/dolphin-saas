"use client";

import { Ban, CheckCircle2, Pencil, TriangleAlert } from "lucide-react";
import { Badge, Button, GlassPanel, cn } from "@dolphin/ui";
import { esMxMessages } from "@/lib/i18n";
import { formatMenuPrice, formatSnoozeRemaining } from "./catalog-utils";
import type { CatalogMenuItemDto } from "./types";

interface MenuItemCardProps {
  item: CatalogMenuItemDto;
  /** Where it is prepared; null when the branch has a single kitchen or none was chosen. */
  kitchenName: string | null;
  timezone: string;
  busy: boolean;
  canManageCatalog: boolean;
  canToggleSnooze: boolean;
  onEdit: () => void;
  onSnooze: () => void;
  onUnsnooze: () => void;
  onActivate: () => void;
}

/** One dish: what it is, its price, and only the states that need attention. */
export function MenuItemCard({
  item,
  kitchenName,
  timezone,
  busy,
  canManageCatalog,
  canToggleSnooze,
  onEdit,
  onSnooze,
  onUnsnooze,
  onActivate,
}: MenuItemCardProps) {
  const { activeSnooze } = item;
  const details = [
    item.itemType === "COMBO" ? "Combo" : null,
    item.variants.length > 0
      ? `${item.variants.length} ${item.variants.length === 1 ? "tamaño" : "tamaños"}`
      : null,
    kitchenName,
    item.prepTimeMinutes > 0 ? `${item.prepTimeMinutes} min` : null,
  ].filter(Boolean);
  const hasAllergens = item.hasMedicalAllergyWarning || item.allergenTags.length > 0;
  const canSnooze = canToggleSnooze && (item.isActive || activeSnooze !== null);

  return (
    <GlassPanel plane={1} radius="card" className="flex h-full flex-col justify-between gap-3 p-3.5">
      <div className="flex items-start gap-3">
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt=""
            loading="lazy"
            className="h-14 w-14 shrink-0 rounded-[var(--radius-control)] border border-[var(--border-subtle)] object-cover"
          />
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h3
            className={cn(
              "text-sm leading-snug font-semibold text-[var(--ink-primary)]",
              !item.isActive && "text-[var(--ink-secondary)]",
            )}
          >
            {item.name}
          </h3>
          {details.length > 0 ? (
            <p className="tabular-nums text-xs text-[var(--ink-secondary)]">
              {details.join(" · ")}
            </p>
          ) : null}
          {hasAllergens ? (
            <p className="flex items-start gap-1.5 text-xs text-[var(--ink-secondary)]">
              <TriangleAlert className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {item.allergenTags.length > 0
                  ? `Alérgenos: ${item.allergenTags.join(", ")}`
                  : "Contiene alérgenos"}
              </span>
            </p>
          ) : null}
          {activeSnooze || !item.isActive ? (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {activeSnooze ? (
                <Badge variant="danger" size="sm" dot>
                  Agotado · {formatSnoozeRemaining(activeSnooze.endsAt, timezone).toLowerCase()}
                </Badge>
              ) : null}
              {!item.isActive ? (
                <Badge variant="neutral" size="sm" dot>
                  {esMxMessages.common.inactive}
                </Badge>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <span className="tabular-nums text-base font-semibold text-[var(--ink-primary)]">
          {formatMenuPrice(item)}
        </span>
        <div className="-mr-2 ml-auto flex items-center">
          {canSnooze ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              shape="control"
              className="px-2.5"
              loading={busy && activeSnooze !== null}
              disabled={busy}
              onClick={activeSnooze ? onUnsnooze : onSnooze}
              aria-label={
                activeSnooze ? `Ya hay ${item.name}` : `Marcar ${item.name} como agotado`
              }
            >
              {activeSnooze ? (
                <CheckCircle2 className="h-4 w-4 text-[var(--status-available)]" aria-hidden="true" />
              ) : (
                <Ban className="h-4 w-4 text-[var(--ink-secondary)]" aria-hidden="true" />
              )}
              <span>{activeSnooze ? "Ya hay" : "Agotar"}</span>
            </Button>
          ) : null}
          {canManageCatalog && !item.isActive ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              shape="control"
              className="px-2.5"
              loading={busy}
              onClick={onActivate}
              aria-label={`Activar ${item.name}`}
            >
              Activar
            </Button>
          ) : null}
          {canManageCatalog ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              shape="control"
              className="px-2.5"
              disabled={busy}
              onClick={onEdit}
              aria-label={`Editar ${item.name}`}
            >
              <Pencil className="h-4 w-4 text-[var(--ink-secondary)]" aria-hidden="true" />
              <span>Editar</span>
            </Button>
          ) : null}
        </div>
      </div>
    </GlassPanel>
  );
}
