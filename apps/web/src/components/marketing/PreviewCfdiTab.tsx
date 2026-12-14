"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button, StatusPill, cn } from "@dolphin/ui";
import type { SampleRecipeCost } from "./preview-data";

export interface PreviewCfdiTabProps {
  recipes: readonly SampleRecipeCost[];
  selectedRecipe: SampleRecipeCost;
  onSelectRecipe: (recipeId: string) => void;
  cfdiMode: "individual" | "global";
  onChangeCfdiMode: (mode: "individual" | "global") => void;
}

/** Interactive recipe costing and SAT CFDI 4.0 preview panel. */
export function PreviewCfdiTab({
  recipes,
  selectedRecipe,
  onSelectRecipe,
  cfdiMode,
  onChangeCfdiMode,
}: PreviewCfdiTabProps) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="flex min-w-0 flex-col justify-between gap-3 border-b border-[var(--border-subtle)] pb-4 sm:border-r sm:border-b-0 sm:pr-4 sm:pb-0">
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-[var(--ink-primary)]">
              Escandallo de receta
            </span>
            <StatusPill variant="available" size="sm">
              Saludable
            </StatusPill>
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1">
            {recipes.map((recipe) => {
              const active = recipe.id === selectedRecipe.id;
              return (
                <button
                  key={recipe.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelectRecipe(recipe.id)}
                  className={cn(
                    "spatial-focus-ring min-h-11 truncate rounded-[var(--radius-control)] px-2.5 text-xs font-medium transition-[background-color,color] duration-150 ease-[var(--ease-out)] motion-reduce:transition-none",
                    active
                      ? "bg-[var(--accent-secondary)] text-[var(--accent-secondary-foreground)] shadow-[var(--elevation-1)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
                  )}
                >
                  {recipe.dish}
                </button>
              );
            })}
          </div>

          <dl className="flex flex-col gap-1.5 border-t border-[var(--border-subtle)] pt-2.5 text-xs">
            <div className="flex items-baseline justify-between gap-2">
              <dt className="text-[var(--ink-secondary)]">
                Costo porción ({selectedRecipe.portion})
              </dt>
              <dd className="tabular-nums font-medium text-[var(--ink-primary)]">
                {selectedRecipe.costMxn}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <dt className="text-[var(--ink-secondary)]">Precio venta</dt>
              <dd className="tabular-nums font-medium text-[var(--ink-primary)]">
                {selectedRecipe.priceMxn}
              </dd>
            </div>
          </dl>
        </div>

        <div className="mt-auto flex min-h-11 items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-xs">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[var(--ink-secondary)]">Food Cost</span>
            <span className="tabular-nums font-medium text-[var(--accent-secondary)]">
              {selectedRecipe.foodCostPct}
            </span>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-[var(--ink-secondary)]">Margen</span>
            <span className="tabular-nums font-medium text-[var(--ink-primary)]">
              {selectedRecipe.marginMxn}
            </span>
          </div>
        </div>
      </div>

      <div className="flex min-w-0 flex-col justify-between gap-3">
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-[var(--ink-primary)]">
              Facturación SAT CFDI 4.0
            </span>
            <span className="font-mono text-xs text-[var(--ink-muted)]">
              XML · PDF
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1">
            <button
              type="button"
              aria-pressed={cfdiMode === "individual"}
              onClick={() => onChangeCfdiMode("individual")}
              className={cn(
                "spatial-focus-ring min-h-11 truncate rounded-[var(--radius-control)] px-2.5 text-xs font-medium transition-[background-color,color] duration-150 ease-[var(--ease-out)] motion-reduce:transition-none",
                cfdiMode === "individual"
                  ? "bg-[var(--accent-secondary)] text-[var(--accent-secondary-foreground)] shadow-[var(--elevation-1)]"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
              )}
            >
              Ticket individual
            </button>
            <button
              type="button"
              aria-pressed={cfdiMode === "global"}
              onClick={() => onChangeCfdiMode("global")}
              className={cn(
                "spatial-focus-ring min-h-11 truncate rounded-[var(--radius-control)] px-2.5 text-xs font-medium transition-[background-color,color] duration-150 ease-[var(--ease-out)] motion-reduce:transition-none",
                cfdiMode === "global"
                  ? "bg-[var(--accent-secondary)] text-[var(--accent-secondary-foreground)] shadow-[var(--elevation-1)]"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
              )}
            >
              Factura Global
            </button>
          </div>

          <dl className="flex flex-col gap-1.5 border-t border-[var(--border-subtle)] pt-2.5 text-xs">
            <div className="flex items-baseline justify-between gap-2">
              <dt className="text-[var(--ink-secondary)]">Esquema</dt>
              <dd className="text-right font-medium text-[var(--ink-primary)]">
                {cfdiMode === "individual"
                  ? "Autofacturación por ticket y PIN"
                  : "Público en general XAXX010101000"}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <dt className="text-[var(--ink-secondary)]">Zona fiscal</dt>
              <dd className="tabular-nums font-medium text-[var(--ink-primary)]">
                IVA 16% o Frontera 8%
              </dd>
            </div>
          </dl>
        </div>

        <Button asChild variant="glass" size="sm" shape="control" className="mt-auto w-full">
          <Link href="/factura">
            <span>Abrir portal de autofacturación</span>
            <ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </div>
  );
}
