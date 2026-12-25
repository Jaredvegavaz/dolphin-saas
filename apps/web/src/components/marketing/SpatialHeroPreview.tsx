"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { motion } from "motion/react";
import { Flame, LayoutGrid, ReceiptText } from "lucide-react";
import {
  DolphinLogo,
  GlassPanel,
  SPATIAL_REDUCED_TRANSITION,
  SPATIAL_SPRING,
  StatusPill,
  cn,
  useSpatialReducedMotion,
} from "@dolphin/ui";
import { PreviewCfdiTab } from "./PreviewCfdiTab";
import { PreviewCocinaTab } from "./PreviewCocinaTab";
import { PreviewMesasTab } from "./PreviewMesasTab";
import {
  INITIAL_KDS_TICKETS,
  INITIAL_TABLES,
  SAMPLE_RECIPES,
  type KdsTicketState,
  type PreviewModuleId,
  type SampleTable,
} from "./preview-data";

interface HeroPreviewTab {
  id: PreviewModuleId;
  label: string;
  icon: ReactNode;
}

const PREVIEW_TABS: readonly HeroPreviewTab[] = [
  {
    id: "mesas",
    label: "Mesas",
    icon: <LayoutGrid className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />,
  },
  {
    id: "cocina",
    label: "Cocina",
    icon: <Flame className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />,
  },
  {
    id: "cfdi",
    label: "Recetas y costos",
    icon: <ReceiptText className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />,
  },
];

function nextTableState(table: SampleTable): SampleTable {
  if (table.state === "available") {
    return {
      ...table,
      state: "occupied",
      stateLabel: "Ocupada",
      guests: 2,
      totalMxn: "$295.00",
      courses: [
        { course: "Entradas", item: "Guacamole clásico", priceMxn: "$185.00" },
        { course: "Bebidas", item: "Agua de horchata", priceMxn: "$110.00" },
      ],
    };
  }
  if (table.state === "occupied") {
    return {
      ...table,
      state: "warning",
      stateLabel: "Cuenta",
    };
  }
  return {
    ...table,
    state: "occupied",
    stateLabel: "Ocupada",
  };
}

function nextKdsState(current: KdsTicketState): KdsTicketState {
  if (current === "pending") return "inProgress";
  if (current === "inProgress") return "ready";
  return "pending";
}

/** Interactive Spatial UI workspace preview embedded directly inside the hero. */
export function SpatialHeroPreview() {
  const tablistId = useId();
  const reducedMotion = useSpatialReducedMotion();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [activeTab, setActiveTab] = useState<PreviewModuleId>("mesas");
  const [hasSwitchedTab, setHasSwitchedTab] = useState(false);

  const [tables, setTables] = useState<SampleTable[]>(() => [...INITIAL_TABLES]);
  const [selectedTableId, setSelectedTableId] = useState<string>("mesa-4");

  const [kdsStates, setKdsStates] = useState<Record<string, KdsTicketState>>({
    "kds-104": "pending",
    "kds-105": "inProgress",
  });

  const [selectedRecipeId, setSelectedRecipeId] = useState<string>("ribeye");
  const [cfdiMode, setCfdiMode] = useState<"individual" | "global">(
    "individual",
  );

  const selectedTable =
    tables.find((table) => table.id === selectedTableId) ?? tables[0];
  const selectedRecipe =
    SAMPLE_RECIPES.find((recipe) => recipe.id === selectedRecipeId) ??
    SAMPLE_RECIPES[0];

  function handleTabChange(nextId: PreviewModuleId) {
    setHasSwitchedTab(true);
    setActiveTab(nextId);
  }

  function handleTabKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    let nextIndex: number | undefined;
    if (event.key === "ArrowRight") {
      nextIndex = (index + 1) % PREVIEW_TABS.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (index - 1 + PREVIEW_TABS.length) % PREVIEW_TABS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = PREVIEW_TABS.length - 1;
    } else {
      return;
    }

    const nextTab = PREVIEW_TABS[nextIndex];
    if (!nextTab) return;
    event.preventDefault();
    handleTabChange(nextTab.id);
    tabRefs.current[nextIndex]?.focus();
  }

  function handleCycleTableState(tableId: string) {
    setTables((prev) =>
      prev.map((item) => (item.id === tableId ? nextTableState(item) : item)),
    );
  }

  function handleCycleTicketState(ticketId: string) {
    setKdsStates((prev) => {
      const current = prev[ticketId] ?? "pending";
      return { ...prev, [ticketId]: nextKdsState(current) };
    });
  }

  return (
    <GlassPanel
      plane={2}
      radius="window"
      className="flex min-w-0 flex-col gap-4 overflow-hidden p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
        <div className="flex items-center gap-2.5">
          <DolphinLogo variant="markOnly" size="sm" label="dolphin" />
          <span className="text-sm font-medium text-[var(--ink-primary)]">
            Sucursal Centro
          </span>
        </div>
        <StatusPill variant="available" size="sm">
          En línea
        </StatusPill>
      </div>

      <div
        role="tablist"
        aria-label="Cambiar vista del sistema"
        className="flex w-full flex-wrap gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1 sm:grid sm:grid-cols-3"
      >
        {PREVIEW_TABS.map((tab, index) => {
          const isSelected = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              ref={(node) => {
                tabRefs.current[index] = node;
              }}
              type="button"
              role="tab"
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => handleTabChange(tab.id)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
              className={cn(
                "spatial-focus-ring relative inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[var(--radius-control)] px-3 text-sm font-medium whitespace-nowrap select-none",
                "transition-colors duration-150 ease-[var(--ease-out)] motion-reduce:transition-none",
                isSelected
                  ? "text-[var(--accent-secondary-foreground)]"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]",
              )}
            >
              {isSelected ? (
                reducedMotion ? (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-[var(--radius-control)] bg-[var(--accent-secondary)] shadow-[var(--elevation-1)]"
                  />
                ) : (
                  <motion.span
                    aria-hidden="true"
                    layoutId={`hero-preview-tab-${tablistId}`}
                    transition={SPATIAL_SPRING}
                    className="pointer-events-none absolute inset-0 rounded-[var(--radius-control)] bg-[var(--accent-secondary)] shadow-[var(--elevation-1)]"
                  />
                )
              ) : null}
              <span className="relative z-10 flex shrink-0 items-center">
                {tab.icon}
              </span>
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      <motion.div
        key={activeTab}
        initial={
          hasSwitchedTab
            ? reducedMotion
              ? { opacity: 0.92 }
              : { opacity: 0.72, y: 4 }
            : false
        }
        animate={{ opacity: 1, y: 0 }}
        transition={reducedMotion ? SPATIAL_REDUCED_TRANSITION : SPATIAL_SPRING}
        role="region"
        aria-label="Vista previa interactiva de dolphin"
        className="min-w-0"
      >
        {activeTab === "mesas" && selectedTable ? (
          <PreviewMesasTab
            tables={tables}
            selectedTable={selectedTable}
            onSelectTable={setSelectedTableId}
            onCycleTableState={handleCycleTableState}
            reducedMotion={reducedMotion}
          />
        ) : null}

        {activeTab === "cocina" ? (
          <PreviewCocinaTab
            tickets={INITIAL_KDS_TICKETS}
            ticketStates={kdsStates}
            onCycleTicketState={handleCycleTicketState}
          />
        ) : null}

        {activeTab === "cfdi" && selectedRecipe ? (
          <PreviewCfdiTab
            recipes={SAMPLE_RECIPES}
            selectedRecipe={selectedRecipe}
            onSelectRecipe={setSelectedRecipeId}
            cfdiMode={cfdiMode}
            onChangeCfdiMode={setCfdiMode}
          />
        ) : null}
      </motion.div>
    </GlassPanel>
  );
}
