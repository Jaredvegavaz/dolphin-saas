"use client";

import { ConciergeBell, ShoppingBag, Truck } from "lucide-react";
import { Badge, Button, GlassPanel, cn } from "@dolphin/ui";
import { StorefrontIdentity } from "./StorefrontIdentity";
import type { PublicStorefrontHeaderDto } from "./types";

export type StorefrontServiceMode = "TAKEOUT" | "DELIVERY";

export interface StorefrontHeaderProps {
  storefront: PublicStorefrontHeaderDto;
  mode: "storefront" | "qr";
  serviceMode?: StorefrontServiceMode;
  onServiceModeChange?: (mode: StorefrontServiceMode) => void;
  tableName?: string;
  callingWaiter?: boolean;
  waiterCalledRecently?: boolean;
  onCallWaiter?: () => void;
}

const SERVICE_MODES = [
  { id: "TAKEOUT", label: "Recoger", icon: ShoppingBag, enabledBy: "pickupEnabled" },
  { id: "DELIVERY", label: "A domicilio", icon: Truck, enabledBy: "deliveryEnabled" },
] as const;

export function StorefrontHeader({
  storefront,
  mode,
  serviceMode = "TAKEOUT",
  onServiceModeChange,
  tableName,
  callingWaiter = false,
  waiterCalledRecently = false,
  onCallWaiter,
}: StorefrontHeaderProps) {
  return (
    <GlassPanel plane={2} radius="window">
      <StorefrontIdentity storefront={storefront}>
        {mode === "storefront" && onServiceModeChange ? (
          <div
            role="group"
            aria-label="Cómo quieres tu pedido"
            className="inline-flex self-start rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1"
          >
            {SERVICE_MODES.filter((option) => storefront[option.enabledBy]).map((option) => {
              const Icon = option.icon;
              const active = serviceMode === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onServiceModeChange(option.id)}
                  className={cn(
                    "spatial-focus-ring inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-tag)] px-4 text-sm font-medium transition-[background-color,color] duration-150 ease-[var(--ease-out)] motion-reduce:transition-none",
                    active
                      ? "bg-[var(--accent-secondary)] text-[var(--accent-secondary-foreground)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{option.label}</span>
                </button>
              );
            })}
          </div>
        ) : null}

        {mode === "qr" ? (
          <div className="flex flex-wrap items-center gap-2.5">
            {tableName ? (
              <Badge variant="occupied" size="md" dot>
                {tableName}
              </Badge>
            ) : null}
            {onCallWaiter ? (
              <Button
                variant={waiterCalledRecently ? "brand" : "glass"}
                size="sm"
                loading={callingWaiter}
                onClick={onCallWaiter}
              >
                <ConciergeBell className="h-4 w-4" aria-hidden="true" />
                <span>{waiterCalledRecently ? "Mesero notificado" : "Llamar al mesero"}</span>
              </Button>
            ) : null}
          </div>
        ) : null}
      </StorefrontIdentity>
    </GlassPanel>
  );
}
