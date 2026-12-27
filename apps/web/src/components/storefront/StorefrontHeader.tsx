"use client";

import { Clock, ConciergeBell, MapPin, Phone, ShoppingBag, Truck } from "lucide-react";
import {
  Badge,
  Button,
  DolphinLogo,
  GlassPanel,
  StatusPill,
  cn,
} from "@dolphin/ui";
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
    <GlassPanel plane={2} radius="window" className="p-4 sm:p-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-3.5">
          <DolphinLogo size="lg" variant="markOnly" className="shrink-0" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-medium tracking-[-0.02em] text-[var(--ink-primary)] sm:text-2xl">
                {storefront.organizationName}
              </h1>
              <span className="text-sm text-[var(--ink-muted)]">
                · {storefront.branchName}
              </span>
              <StatusPill
                variant={storefront.isOpen ? "available" : "warning"}
                size="sm"
              >
                {storefront.isOpen ? "Abierto ahora" : "Cerrado"}
              </StatusPill>
            </div>

            {storefront.tagline ? (
              <p className="mt-1 text-sm text-[var(--ink-secondary)]">
                {storefront.tagline}
              </p>
            ) : null}

            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--ink-muted)]">
              <span className="tabular-nums inline-flex items-center gap-1.5">
                <Clock className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" strokeWidth={1.5} aria-hidden="true" />
                Prep. aprox. {storefront.prepTimeMinutesDefault} min
              </span>
              {storefront.address ? (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" strokeWidth={1.5} aria-hidden="true" />
                  <span className="max-w-[260px] truncate sm:max-w-none">
                    {storefront.address}
                  </span>
                </span>
              ) : null}
              {storefront.phone ? (
                <span className="tabular-nums inline-flex items-center gap-1.5">
                  <Phone className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" strokeWidth={1.5} aria-hidden="true" />
                  {storefront.phone}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        {mode === "storefront" && onServiceModeChange ? (
          <div
            role="group"
            aria-label="Modalidad de pedido"
            className="inline-flex self-start rounded-[var(--radius-tag)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1 md:self-center"
          >
            {storefront.pickupEnabled ? (
              <button
                type="button"
                onClick={() => onServiceModeChange("TAKEOUT")}
                className={cn(
                  "spatial-focus-ring inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] px-4 text-sm font-medium transition-[background-color,color] duration-150 ease-[var(--ease-out)] motion-reduce:transition-none",
                  serviceMode === "TAKEOUT"
                    ? "bg-[var(--accent-secondary)] text-[var(--accent-secondary-foreground)] shadow-[var(--elevation-1)]"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
                )}
              >
                <ShoppingBag className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                <span>Recoger</span>
              </button>
            ) : null}
            {storefront.deliveryEnabled ? (
              <button
                type="button"
                onClick={() => onServiceModeChange("DELIVERY")}
                className={cn(
                  "spatial-focus-ring inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] px-4 text-sm font-medium transition-[background-color,color] duration-150 ease-[var(--ease-out)] motion-reduce:transition-none",
                  serviceMode === "DELIVERY"
                    ? "bg-[var(--accent-secondary)] text-[var(--accent-secondary-foreground)] shadow-[var(--elevation-1)]"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
                )}
              >
                <Truck className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                <span>A domicilio</span>
              </button>
            ) : null}
          </div>
        ) : null}

        {mode === "qr" ? (
          <div className="flex flex-wrap items-center gap-2.5 self-start md:self-center">
            {tableName ? (
              <Badge variant="occupied" size="md" dot>
                Mesa {tableName}
              </Badge>
            ) : null}
            {onCallWaiter ? (
              <Button
                variant={waiterCalledRecently ? "brand" : "glass"}
                size="sm"
                loading={callingWaiter}
                onClick={onCallWaiter}
              >
                <ConciergeBell className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                <span>
                  {waiterCalledRecently
                    ? "Mesero notificado"
                    : "Llamar al mesero"}
                </span>
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </GlassPanel>
  );
}
