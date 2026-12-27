"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import {
  EmptyState,
  GlassPanel,
  Input,
  PillBar,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@dolphin/ui";
import type {
  PosCatalogCategoryDto,
  PosCatalogItemDto,
  PosOrderDetailDto,
} from "@/components/pos/types";
import type { SubmitWaiterRoundInput, WaiterOfflineRoundLineSummary } from "@/schemas/waiter";
import { DraftRoundTray } from "./DraftRoundTray";
import { useRoundDraft } from "./useRoundDraft";
import { WaiterItemSheet } from "./WaiterItemSheet";
import { hasOptions, WaiterMenuRow } from "./WaiterMenuRow";

const ALL_CATEGORIES = "ALL";

export interface MobileOrderTakerProps {
  order: PosOrderDetailDto;
  categories: PosCatalogCategoryDto[];
  items: PosCatalogItemDto[];
  isOnline: boolean;
  /** The search box is opened from the header of the table. */
  searchOpen: boolean;
  onSubmitRound: (
    input: SubmitWaiterRoundInput,
    summaries: WaiterOfflineRoundLineSummary[],
  ) => Promise<boolean>;
}

function matches(item: PosCatalogItemDto, query: string): boolean {
  return [item.name, item.description, item.sku].some((text) =>
    (text ?? "").toLowerCase().includes(query),
  );
}

/** Menu as a list with one hand: category, plus, send. */
export function MobileOrderTaker({
  order,
  categories,
  items,
  isOnline,
  searchOpen,
  onSubmitRound,
}: MobileOrderTakerProps) {
  const [chosenCourseId, setChosenCourseId] = useState<string | null>(
    order.courses.find((course) => course.name.toLowerCase().includes("fuerte"))?.id ?? null,
  );
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? ALL_CATEGORIES);
  const [searchText, setSearchText] = useState("");
  const [customizing, setCustomizing] = useState<PosCatalogItemDto | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const draft = useRoundDraft(order.id);

  const course =
    order.courses.find((candidate) => candidate.id === chosenCourseId) ?? order.courses[0] ?? null;
  const query = searchOpen ? searchText.trim().toLowerCase() : "";
  // A search looks through the whole menu, whatever category is open.
  const visible = query
    ? items.filter((item) => matches(item, query))
    : items.filter((item) => categoryId === ALL_CATEGORIES || item.categoryId === categoryId);

  async function sendRound() {
    if (draft.lines.length === 0) return;
    setSubmitting(true);
    try {
      const { input, summaries } = draft.buildRound();
      if (await onSubmitRound(input, summaries)) draft.clear();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {searchOpen ? (
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-[var(--ink-muted)]"
            aria-hidden="true"
          />
          <Input
            autoFocus
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            placeholder="Buscar en todo el menú"
            aria-label="Buscar en todo el menú"
            className="pl-11"
          />
        </div>
      ) : null}

      {query ? null : (
        <PillBar
          ariaLabel="Categorías del menú"
          emphasis="solid"
          value={categoryId}
          onValueChange={setCategoryId}
          items={[
            ...categories.map((category) => ({ id: category.id, label: category.name })),
            { id: ALL_CATEGORIES, label: "Todo" },
          ]}
          className="w-full"
        />
      )}

      {order.courses.length > 1 && course ? (
        <div className="flex items-center justify-between gap-3">
          <span id="round-course" className="text-sm text-[var(--ink-muted)]">
            Se sirve en
          </span>
          <Select value={course.id} onValueChange={setChosenCourseId}>
            <SelectTrigger aria-labelledby="round-course" className="w-auto min-w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {order.courses.map(({ id, name }) => (
                <SelectItem key={id} value={id}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}

      {visible.length === 0 ? (
        <GlassPanel plane={2} radius="card">
          <EmptyState
            title={query ? "No encontramos ese platillo" : "Esta categoría está vacía"}
            description={query ? "Prueba con otra palabra." : "Elige otra categoría."}
          />
        </GlassPanel>
      ) : (
        <GlassPanel asChild plane={2} radius="card" className="overflow-hidden">
          <ul className="divide-y divide-[var(--border-subtle)]" aria-label="Platillos">
            {visible.map((item) => (
              <WaiterMenuRow
                key={item.id}
                item={item}
                draftLines={draft.lines.filter((line) => line.menuItem.id === item.id)}
                onOpen={() => setCustomizing(item)}
                onAdd={() =>
                  hasOptions(item)
                    ? setCustomizing(item)
                    : draft.addPlain(item, course?.id ?? null)
                }
                onRemove={() => draft.removeOne(item.id)}
              />
            ))}
          </ul>
        </GlassPanel>
      )}

      <DraftRoundTray
        draft={draft}
        onSubmit={() => void sendRound()}
        submitting={submitting}
        isOnline={isOnline}
      />

      <WaiterItemSheet
        item={customizing}
        courses={order.courses}
        defaultCourseId={course?.id ?? null}
        onClose={() => setCustomizing(null)}
        onConfirm={draft.addCustom}
      />
    </div>
  );
}
