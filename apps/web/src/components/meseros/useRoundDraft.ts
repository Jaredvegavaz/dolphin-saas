"use client";

import { useState } from "react";
import type { PosCatalogItemDto } from "@/components/pos/types";
import { writeDeclaredAllergy } from "@/lib/allergy-note";
import type { SubmitWaiterRoundInput, WaiterOfflineRoundLineSummary } from "@/schemas/waiter";
import type { WaiterDraftSelection } from "./WaiterItemSheet";

export interface DraftRoundLine {
  clientLineUuid: string;
  menuItem: PosCatalogItemDto;
  variantId: string | null;
  variantName: string | null;
  orderCourseId: string | null;
  qty: number;
  selectedModifiers: WaiterDraftSelection["selectedModifiers"];
  comboSelections: WaiterDraftSelection["comboSelections"];
  modifierSummary: string | null;
  unitEstimatedCents: number;
  kitchenNote: string | null;
}

function createUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `w-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** What makes a dish different from the plain one: size, options, note. */
export function describeDraftLine(line: DraftRoundLine): string {
  return [line.variantName, line.modifierSummary, line.kitchenNote].filter(Boolean).join(", ");
}

/** Dishes the waiter is writing down, before they reach the kitchen. */
export function useRoundDraft(orderId: string) {
  const [lines, setLines] = useState<DraftRoundLine[]>([]);
  const [note, setNote] = useState("");
  /** null: nobody declared an allergy for this round. */
  const [allergy, setAllergy] = useState<string | null>(null);

  /** The course is left open: the server takes the one of the dish's category. */
  function addPlain(item: PosCatalogItemDto) {
    setLines((prev) => {
      const same = prev.find(
        (line) =>
          line.menuItem.id === item.id &&
          line.variantId === null &&
          line.orderCourseId === null &&
          line.selectedModifiers.length === 0 &&
          line.comboSelections.length === 0 &&
          line.kitchenNote === null,
      );
      if (same) {
        return prev.map((line) => (line === same ? { ...line, qty: line.qty + 1 } : line));
      }
      return [
        ...prev,
        {
          clientLineUuid: createUuid(),
          menuItem: item,
          variantId: null,
          variantName: null,
          orderCourseId: null,
          qty: 1,
          selectedModifiers: [],
          comboSelections: [],
          modifierSummary: null,
          unitEstimatedCents: item.basePriceCents,
          kitchenNote: null,
        },
      ];
    });
  }

  function addCustom(selection: WaiterDraftSelection) {
    setLines((prev) => [...prev, { clientLineUuid: createUuid(), ...selection }]);
  }

  function adjustQty(clientLineUuid: string, delta: number) {
    setLines((prev) =>
      prev
        .map((line) =>
          line.clientLineUuid === clientLineUuid ? { ...line, qty: line.qty + delta } : line,
        )
        .filter((line) => line.qty > 0),
    );
  }

  /** Takes one back from the last line of that dish. */
  function removeOne(menuItemId: string) {
    const last = lines.findLast((line) => line.menuItem.id === menuItemId);
    if (last) adjustQty(last.clientLineUuid, -1);
  }

  function clear() {
    setLines([]);
    setNote("");
    setAllergy(null);
  }

  function buildRound(): {
    input: SubmitWaiterRoundInput;
    summaries: WaiterOfflineRoundLineSummary[];
  } {
    return {
      input: {
        clientRoundUuid: createUuid(),
        orderId,
        lines: lines.map((line) => ({
          clientLineUuid: line.clientLineUuid,
          menuItemId: line.menuItem.id,
          variantId: line.variantId,
          orderCourseId: line.orderCourseId,
          qty: line.qty,
          selectedModifiers: line.selectedModifiers,
          comboSelections: line.comboSelections,
          kitchenNote: line.kitchenNote,
        })),
        orderKitchenNote:
          (allergy?.trim() ? writeDeclaredAllergy(note, allergy) : note.trim()) || undefined,
        hasAllergy: allergy !== null || undefined,
      },
      summaries: lines.map((line) => ({
        name: line.variantName
          ? `${line.menuItem.name} · ${line.variantName}`
          : line.menuItem.name,
        qty: line.qty,
        subtotalCents: line.unitEstimatedCents * line.qty,
        kitchenNote: line.kitchenNote,
      })),
    };
  }

  return {
    lines,
    note,
    setNote,
    allergy,
    setAllergy,
    totalQty: lines.reduce((sum, line) => sum + line.qty, 0),
    totalCents: lines.reduce((sum, line) => sum + line.unitEstimatedCents * line.qty, 0),
    addPlain,
    addCustom,
    adjustQty,
    removeOne,
    clear,
    buildRound,
  };
}

export type RoundDraft = ReturnType<typeof useRoundDraft>;
