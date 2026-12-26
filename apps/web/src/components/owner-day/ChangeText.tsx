import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "@dolphin/ui";
import { describeChange } from "./format";

/** The arrow and the words say it; the color only helps. */
export function ChangeText({
  changePct,
  className,
}: {
  changePct: number | null;
  className?: string;
}) {
  const Icon =
    changePct === null || changePct === 0 ? Minus : changePct > 0 ? TrendingUp : TrendingDown;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 font-semibold text-[var(--ink-primary)]",
        changePct === null && "font-normal text-[var(--ink-secondary)]",
        className,
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn(
          "h-4 w-4 shrink-0",
          changePct === null || changePct === 0
            ? "text-[var(--ink-muted)]"
            : changePct > 0
              ? "text-[var(--status-available)]"
              : "text-[var(--status-danger)]",
        )}
      />
      {describeChange(changePct)}
    </span>
  );
}
