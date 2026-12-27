import type { CSSProperties } from "react";
import { cn } from "@dolphin/ui";

/** Width of a monospaced letter compared with its height. */
const LETTER_RATIO = 0.62;

/** A ticket exactly as it prints: it shrinks to fit a phone instead of losing its right side. */
export function TicketPaper({
  text,
  label = "Contenido del ticket",
  className,
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const columns = Math.max(1, ...text.split("\n").map((line) => line.length));
  const style: CSSProperties = {
    fontSize: `min(0.8125rem, calc(100cqw / ${(columns * LETTER_RATIO).toFixed(1)}))`,
  };
  return (
    <div
      tabIndex={0}
      role="region"
      aria-label={label}
      className={cn(
        "spatial-focus-ring max-h-80 overflow-y-auto rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4",
        className,
      )}
    >
      <div className="@container">
        <pre style={style} className="font-mono leading-relaxed text-[var(--ink-primary)]">
          {text}
        </pre>
      </div>
    </div>
  );
}
