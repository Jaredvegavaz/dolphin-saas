import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/cn";

export interface SpatialCanvasProps extends HTMLAttributes<HTMLElement> {
  theme?: "light" | "spatial-dark";
  as?: "div" | "main" | "section";
  children?: ReactNode;
}

/** Full-page background and theme scope. */
export function SpatialCanvas({
  theme = "light",
  as = "div",
  className,
  style,
  children,
  ...props
}: SpatialCanvasProps) {
  const Component = as;

  return (
    <Component
      data-theme={theme === "spatial-dark" ? "spatial-dark" : undefined}
      className={cn(
        "relative min-h-screen w-full font-sans text-[var(--ink-primary)] antialiased",
        className,
      )}
      style={{
        backgroundColor: "var(--canvas-base)",
        ...style,
      }}
      {...props}
    >
      {children}
    </Component>
  );
}
