"use client";

import { useState } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@dolphin/ui";
import type { KitchenCrewMember } from "@/lib/kitchen-crew";
import { findKitchenAskingCook, groupCrewByKitchen } from "./kds-cook";
import type { KdsStationDto, KdsTicketLineDto } from "./types";

interface CookQuestion {
  station: KdsStationDto;
  dishes: string;
  onAnswer: (cookId?: string) => void;
}

/** Asks who cooked the dishes, only in the kitchens that work with names. */
export function useCookQuestion(
  stations: readonly KdsStationDto[],
  screenStationId: string | undefined,
) {
  const [question, setQuestion] = useState<CookQuestion | null>(null);

  function askCook(lines: readonly KdsTicketLineDto[], onAnswer: (cookId?: string) => void) {
    const asking = findKitchenAskingCook(lines, screenStationId, stations);
    if (!asking) {
      onAnswer();
      return;
    }
    const dishes = [...new Set(asking.lines.map((line) => line.productNameSnapshot))].join(", ");
    setQuestion({ station: asking.station, dishes, onAnswer });
  }

  return { question, askCook, closeQuestion: () => setQuestion(null) };
}

export function CrewButtons({
  label,
  people,
  describe,
  onPick,
}: {
  label: string;
  people: readonly KitchenCrewMember[];
  /** Small text next to each name. */
  describe?: (person: KitchenCrewMember) => string;
  onPick: (employeeId: string) => void;
}) {
  if (people.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-medium text-[var(--ink-secondary)]">{label}</h3>
      <div className="grid gap-2 sm:grid-cols-2">
        {people.map((person) => (
          <Button
            key={person.employeeId}
            type="button"
            variant="glass"
            size="lg"
            className="w-full"
            onClick={() => onPick(person.employeeId)}
          >
            <span className="truncate">{person.name}</span>
            {describe ? (
              <span className="shrink-0 text-sm font-normal text-[var(--ink-secondary)]">
                {describe(person)}
              </span>
            ) : null}
          </Button>
        ))}
      </div>
    </section>
  );
}

export function KdsCookPicker({
  question,
  crew,
  onClose,
}: {
  question: CookQuestion | null;
  crew: readonly KitchenCrewMember[];
  onClose: () => void;
}) {
  if (!question) return null;
  const { here, others } = groupCrewByKitchen(crew, question.station.id);
  const answer = (cookId?: string) => {
    onClose();
    question.onAnswer(cookId);
  };
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent data-theme="spatial-dark" className="max-w-lg">
        <DialogHeader>
          <DialogTitle>¿Quién lo hizo?</DialogTitle>
          <DialogDescription>{question.dishes}</DialogDescription>
        </DialogHeader>
        <div className="mt-4 flex max-h-[60dvh] flex-col gap-4 overflow-y-auto p-1">
          <CrewButtons label={`Hoy en ${question.station.name}`} people={here} onPick={answer} />
          <CrewButtons
            label={here.length > 0 ? "Los demás" : "Personal de cocina"}
            people={others}
            onPick={answer}
          />
          <Button type="button" variant="ghost" className="w-full" onClick={() => answer()}>
            Lo hicimos entre varios
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
