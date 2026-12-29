import { cn } from "../lib/cn";

/** The four installable faces of Dolphin; every one is the same software. */
export type DolphinApp = "dolphin" | "caja" | "meseros" | "cocina";

export interface DolphinLogoProps {
  /** Which icon to show. Defaults to the main one. */
  app?: DolphinApp;
  variant?: "markOnly" | "full";
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
  label?: string;
}

const SIZE_CONFIG = {
  sm: { px: 32, mark: "h-8 w-8", wordmark: "text-lg", gap: "gap-2.5" },
  md: { px: 40, mark: "h-10 w-10", wordmark: "text-xl", gap: "gap-3" },
  lg: { px: 48, mark: "h-12 w-12", wordmark: "text-2xl", gap: "gap-3" },
  xl: { px: 76, mark: "h-19 w-19", wordmark: "text-3xl", gap: "gap-4" },
} as const;

/** App icon of the jade dolphin and optional lowercase wordmark. */
export function DolphinLogo({
  app = "dolphin",
  variant = "full",
  size = "md",
  className,
  label = "dolphin",
}: DolphinLogoProps) {
  const tokens = SIZE_CONFIG[size];
  const isMarkOnly = variant === "markOnly";

  return (
    <span
      className={cn("inline-flex items-center select-none", tokens.gap, className)}
      aria-label={!isMarkOnly && label !== "dolphin" ? label : undefined}
    >
      <img
        src={`/marca/${app}.webp`}
        width={tokens.px}
        height={tokens.px}
        alt={isMarkOnly ? label : ""}
        decoding="async"
        className={cn("shrink-0 rounded-[22.5%] bg-[var(--brand-deep)]", tokens.mark)}
      />
      {isMarkOnly ? null : (
        <span
          className={cn(
            "font-sans font-semibold leading-none tracking-[-0.02em] text-[var(--ink-primary)]",
            tokens.wordmark,
          )}
        >
          dolphin
        </span>
      )}
    </span>
  );
}
