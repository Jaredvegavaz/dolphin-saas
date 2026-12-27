"use client";

import { Fragment } from "react";
import { ListFilter, Search, X } from "lucide-react";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Input,
} from "@dolphin/ui";

export interface FilterGroup {
  id: string;
  label: string;
  value: string;
  /** Value that means "no filter". */
  defaultValue: string;
  options: ReadonlyArray<{ value: string; label: string; count?: number }>;
  onChange: (value: string) => void;
}

/** Below this many rows, looking is faster than searching. */
const USEFUL_FROM = 8;

interface ListToolbarProps {
  /** Rows without any filter. A short list shows no toolbar at all. */
  itemCount?: number;
  /** Omit the search when the list only needs filters. */
  search?: { value: string; label: string; onChange: (value: string) => void };
  filters?: FilterGroup[];
}

/** Search plus a single "Filtros" button; active filters become removable chips. */
export function ListToolbar({
  itemCount = USEFUL_FROM,
  search,
  filters = [],
}: ListToolbarProps) {
  const active = filters.filter((group) => group.value !== group.defaultValue);
  if (itemCount < USEFUL_FROM && active.length === 0 && !search?.value) return null;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        {search ? (
          <div className="relative min-w-0 max-w-md flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
              aria-hidden="true"
            />
            <Input
              value={search.value}
              onChange={(event) => search.onChange(event.target.value)}
              placeholder={search.label}
              aria-label={search.label}
              className="pl-10 pr-11"
            />
            {search.value ? (
              <button
                type="button"
                onClick={() => search.onChange("")}
                aria-label="Limpiar búsqueda"
                className="spatial-focus-ring absolute top-1/2 right-0 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-[var(--radius-control)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        ) : null}

        {filters.length > 0 ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" size="sm" variant="glass" className="shrink-0">
                <ListFilter className="h-4 w-4" aria-hidden="true" />
                <span>{active.length > 0 ? `Filtros (${active.length})` : "Filtros"}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="max-h-[var(--radix-dropdown-menu-content-available-height)] min-w-60 overflow-y-auto"
            >
              {filters.map((group, index) => (
                <Fragment key={group.id}>
                  {index > 0 ? <DropdownMenuSeparator /> : null}
                  <DropdownMenuLabel>{group.label}</DropdownMenuLabel>
                  <DropdownMenuRadioGroup value={group.value} onValueChange={group.onChange}>
                    {group.options.map((option) => (
                      <DropdownMenuRadioItem key={option.value} value={option.value}>
                        <span className="flex-1">{option.label}</span>
                        {option.count !== undefined ? (
                          <span className="tabular-nums ml-4 text-xs text-[var(--ink-secondary)]">
                            {option.count}
                          </span>
                        ) : null}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </Fragment>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>

      {active.length > 0 ? (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtros activos">
          {active.map((group) => {
            const label =
              group.options.find((option) => option.value === group.value)?.label ?? group.value;
            return (
              <button
                key={group.id}
                type="button"
                onClick={() => group.onChange(group.defaultValue)}
                aria-label={`Quitar filtro ${label}`}
                className="spatial-focus-ring inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] border border-[var(--accent-secondary)] bg-[var(--accent-secondary-soft)] px-3.5 text-sm font-medium text-[var(--ink-primary)]"
              >
                <span>{label}</span>
                <X className="h-4 w-4 text-[var(--ink-secondary)]" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
