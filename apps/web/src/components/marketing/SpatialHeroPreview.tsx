"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { Flame, LayoutGrid, ReceiptText } from "lucide-react";
import {
  DolphinLogo,
  GlassPanel,
  PillBar,
  SPATIAL_REDUCED_TRANSITION,
  SPATIAL_SPRING,
  StatusPill,
  useSpatialReducedMotion,
  type PillBarItem,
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

const PREVIEW_TABS: PillBarItem[] = [
  {
    id: "mesas",
    label: "Plano de Mesas",
    icon: <LayoutGrid className="h-4 w-4" aria-hidden="true" />,
  },
  {
    id: "cocina",
    label: "Cocina KDS",
    icon: <Flame className="h-4 w-4" aria-hidden="true" />,
  },
  {
    id: "cfdi",
    label: "Escandallos y CFDI 4.0",
    icon: <ReceiptText className="h-4 w-4" aria-hidden="true" />,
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
      stateLabel: "Cuenta solicitada",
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
  const reducedMotion = useSpatialReducedMotion();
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

  function handleTabChange(nextId: string) {
    if (nextId === "mesas" || nextId === "cocina" || nextId === "cfdi") {
      setHasSwitchedTab(true);
      setActiveTab(nextId);
    }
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
          <span className="text-sm font-semibold text-[var(--ink-primary)]">
            Sucursal Centro
          </span>
        </div>
        <StatusPill variant="available" size="sm">
          En línea
        </StatusPill>
      </div>

      <PillBar
        items={PREVIEW_TABS}
        value={activeTab}
        onValueChange={handleTabChange}
        ariaLabel="Cambiar vista del sistema"
        className="w-full"
      />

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
