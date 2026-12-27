"use client";

import type { ComponentPropsWithRef, CSSProperties, ReactNode } from "react";
import { Slot } from "@radix-ui/react-slot";
import { cn } from "../../lib/cn";

export type GlassPlane = 1 | 2 | 3;
export type GlassRadius = "window" | "sheet" | "card" | "control" | "pill";

export interface GlassPanelProps extends ComponentPropsWithRef<"div"> {
  plane?: GlassPlane;
  radius?: GlassRadius;
  specular?: boolean;
  asChild?: boolean;
  children?: ReactNode;
}

const PLANE_TOKENS: Record<GlassPlane, { background: string; elevation: string }> = {
  1: { background: "var(--glass-plane-2)", elevation: "var(--elevation-1)" },
  2: { background: "var(--glass-plane-2)", elevation: "var(--elevation-2)" },
  3: { background: "var(--glass-plane-3)", elevation: "var(--elevation-3)" },
};

const RADIUS_TOKENS: Record<GlassRadius, string> = {
  window: "var(--radius-window)",
  sheet: "var(--radius-sheet)",
  card: "var(--radius-card)",
  control: "var(--radius-control)",
  pill: "var(--radius-pill)",
};

/** Opaque surface with a hairline. Plane 3 is for what floats and is the only one with a shadow. */
export function GlassPanel({
  plane = 2,
  radius = "card",
  specular = true,
  asChild = false,
  className,
  style,
  children,
  ...props
}: GlassPanelProps) {
  const Component = asChild ? Slot : "div";
  const planeTokens = PLANE_TOKENS[plane];
  const radiusToken = RADIUS_TOKENS[radius];

  const surfaceStyle: CSSProperties = {
    backgroundColor: planeTokens.background,
    borderRadius: radiusToken,
    boxShadow: specular
      ? `var(--surface-line), ${planeTokens.elevation}`
      : planeTokens.elevation,
    ...style,
  };

  return (
    <Component
      className={cn("relative text-[var(--ink-primary)]", className)}
      style={surfaceStyle}
      {...props}
    >
      {children}
    </Component>
  );
}
