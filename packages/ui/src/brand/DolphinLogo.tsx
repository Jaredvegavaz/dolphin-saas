import type { SVGProps } from "react";
import { cn } from "../lib/cn";

export interface DolphinLogoProps {
  variant?: "markOnly" | "full";
  size?: "sm" | "md" | "lg";
  className?: string;
  label?: string;
}

const SIZE_CONFIG = {
  sm: {
    mark: "h-7 w-7",
    wordmark: "text-base",
    gap: "gap-2",
  },
  md: {
    mark: "h-9 w-9",
    wordmark: "text-xl",
    gap: "gap-2.5",
  },
  lg: {
    mark: "h-12 w-12",
    wordmark: "text-2xl",
    gap: "gap-3",
  },
} as const;

interface DolphinMarkProps extends SVGProps<SVGSVGElement> {
  label?: string;
  decorative?: boolean;
}

function DolphinMark({ label = "dolphin", decorative = false, className, ...props }: DolphinMarkProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : label}
      aria-hidden={decorative ? true : undefined}
      className={cn("shrink-0 rounded-[24%] shadow-[var(--elevation-1)]", className)}
      {...props}
    >
      {/* Pearl frosted-glass squircle with subtle edge border */}
      <rect
        x="1"
        y="1"
        width="46"
        height="46"
        rx="24%"
        fill="var(--glass-plane-3)"
        stroke="var(--border-subtle)"
        strokeWidth="1"
      />
      {/* 1px specular white inner highlight */}
      <rect
        x="2"
        y="2"
        width="44"
        height="44"
        rx="22%"
        fill="none"
        stroke="var(--glass-specular-edge)"
        strokeWidth="1"
      />
      {/* Lagoon Teal dorsal jumping dolphin arc */}
      <path
        d="M10.5 32.5C12.5 16 25 11 36.5 21.5C37.2 22.1 36.7 23.1 35.7 23.2C27.5 20.5 19.5 23.5 14.5 33.5C13.4 34.4 11.2 33.9 10.5 32.5Z"
        fill="var(--accent-secondary)"
        fillOpacity="0.88"
      />
      {/* Luminous Coral overlapping belly and wave arc */}
      <path
        d="M12 34.5C18.5 19.5 30 20 37.5 30.8C31.2 27.3 21.5 27.8 15.5 35.4C13.8 36.7 11.6 35.8 12 34.5Z"
        fill="var(--accent-primary)"
        fillOpacity="0.84"
      />
    </svg>
  );
}

/** Minimalist Dolphin logomark and optional lowercase geometric wordmark. */
export function DolphinLogo({
  variant = "full",
  size = "md",
  className,
  label = "dolphin",
}: DolphinLogoProps) {
  const tokens = SIZE_CONFIG[size];

  if (variant === "markOnly") {
    return (
      <span className={cn("inline-flex items-center justify-center", className)}>
        <DolphinMark label={label} className={tokens.mark} />
      </span>
    );
  }

  return (
    <span
      className={cn("inline-flex items-center select-none", tokens.gap, className)}
      aria-label={label !== "dolphin" ? label : undefined}
    >
      <DolphinMark decorative className={tokens.mark} />
      <span
        className={cn(
          "font-sans font-semibold leading-none tracking-[-0.02em] text-[var(--ink-primary)]",
          tokens.wordmark,
        )}
      >
        dolphin
      </span>
    </span>
  );
}
