import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { GlassPanel, cn } from "@dolphin/ui";

interface RowListProps {
  label: string;
  /** Column titles, shown from tablet width up. Leave them out when the values explain themselves. */
  columns?: ReadonlyArray<{ label: string; align?: "right" }>;
  /** Tailwind grid template shared by the titles and every row. */
  gridClassName?: string;
  children: ReactNode;
}

/** Compact administrative list: one line per record. */
export function RowList({ label, columns, gridClassName, children }: RowListProps) {
  return (
    <GlassPanel plane={1} radius="card" className="overflow-hidden">
      {columns ? (
        <div
          aria-hidden="true"
          className={cn(
            "hidden items-center gap-x-4 border-b border-[var(--border-subtle)] px-4 py-2.5 text-xs font-medium text-[var(--ink-secondary)] md:grid",
            gridClassName,
          )}
        >
          {columns.map((column) => (
            <span key={column.label} className={cn(column.align === "right" && "text-right")}>
              {column.label}
            </span>
          ))}
          <span />
        </div>
      ) : null}
      <ul aria-label={label} className="divide-y divide-[var(--border-subtle)]">
        {children}
      </ul>
    </GlassPanel>
  );
}

interface RowButtonProps {
  gridClassName: string;
  title: string;
  subtitle?: ReactNode;
  /** Picture or initials before the title. */
  leading?: ReactNode;
  onOpen: () => void;
  /** Cells for the remaining columns; they stack at the right on phones. */
  children?: ReactNode;
}

/** The whole row is the touch target and opens the record. */
export function RowButton({
  gridClassName,
  title,
  subtitle,
  leading,
  onOpen,
  children,
}: RowButtonProps) {
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          "spatial-focus-ring grid min-h-14 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-4 py-2.5 text-left hover:bg-[var(--surface-subtle)]",
          gridClassName,
        )}
      >
        <span className="flex min-w-0 items-center gap-3">
          {leading}
          <span className="flex min-w-0 flex-col">
            <span className="text-sm font-semibold text-[var(--ink-primary)]">{title}</span>
            {subtitle ? (
              <span className="text-xs text-[var(--ink-secondary)]">{subtitle}</span>
            ) : null}
          </span>
        </span>
        <span className="flex flex-col items-end gap-1 md:contents">{children}</span>
        <ChevronRight
          className="hidden h-4 w-4 text-[var(--ink-muted)] md:block"
          aria-hidden="true"
        />
      </button>
    </li>
  );
}
