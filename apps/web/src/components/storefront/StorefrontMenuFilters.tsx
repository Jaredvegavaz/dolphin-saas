"use client";

import { useRef, type KeyboardEvent } from "react";
import { Search } from "lucide-react";
import { Input, cn } from "@dolphin/ui";

export interface MenuCategoryFilterItem {
  id: string;
  label: string;
  count: number;
}

export interface StorefrontMenuFiltersProps {
  categories: readonly MenuCategoryFilterItem[];
  selectedCategory: string;
  onSelectCategory: (id: string) => void;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
}

/** Wrapping category chip bar and non-truncating menu search input for public menus. */
export function StorefrontMenuFilters({
  categories,
  selectedCategory,
  onSelectCategory,
  searchQuery,
  onSearchQueryChange,
}: StorefrontMenuFiltersProps) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function handleKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    let nextIndex: number | undefined;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (index + 1) % categories.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (index - 1 + categories.length) % categories.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = categories.length - 1;
    } else {
      return;
    }

    const nextCategory = categories[nextIndex];
    if (!nextCategory) return;
    event.preventDefault();
    onSelectCategory(nextCategory.id);
    tabRefs.current[nextIndex]?.focus();
  }

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
      <div
        role="tablist"
        aria-label="Categorías del menú"
        className="flex flex-wrap gap-2"
      >
        {categories.map((category, index) => {
          const isSelected = category.id === selectedCategory;
          return (
            <button
              key={category.id}
              ref={(node) => {
                tabRefs.current[index] = node;
              }}
              type="button"
              role="tab"
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onSelectCategory(category.id)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className={cn(
                "spatial-focus-ring inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-pill)] border px-3.5 text-sm font-medium whitespace-nowrap select-none",
                "transition-[background-color,border-color,color] duration-150 ease-[var(--ease-out)] motion-reduce:transition-none",
                isSelected
                  ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary)] text-[var(--accent-secondary-foreground)] shadow-[var(--elevation-1)]"
                  : "border-[var(--border-subtle)] bg-[var(--glass-plane-2)] text-[var(--ink-secondary)] hover:bg-[var(--glass-plane-3)] hover:text-[var(--ink-primary)]",
              )}
            >
              <span>{category.label}</span>
              <span
                className={cn(
                  "tabular-nums inline-flex min-w-5 items-center justify-center rounded-[var(--radius-pill)] px-1.5 py-0.5 text-xs font-medium leading-none",
                  isSelected
                    ? "border border-[var(--glass-specular-edge)] text-[var(--accent-secondary-foreground)]"
                    : "bg-[var(--surface-subtle)] text-[var(--ink-muted)]",
                )}
              >
                {category.count}
              </span>
            </button>
          );
        })}
      </div>

      <div className="relative w-full shrink-0 lg:w-64">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]"
          strokeWidth={1.5}
          aria-hidden="true"
        />
        <Input
          value={searchQuery}
          onChange={(e) => onSearchQueryChange(e.target.value)}
          placeholder="Buscar en el menú"
          className="pl-10"
          aria-label="Buscar platillos"
        />
      </div>
    </div>
  );
}
