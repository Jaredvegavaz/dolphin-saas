"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@dolphin/ui";
import type { KitchenCrewMember } from "@/lib/kitchen-crew";
import { CrewButtons } from "./KdsCookPicker";
import { groupCrewByKitchen } from "./kds-cook";
import type { KdsTicketLineDto } from "./types";

/** The manager gives a dish to another cook, seeing how much each one has. */
export function KdsAssignPicker({
  dish,
  stationId,
  crew,
  pendingByCook,
  onPick,
  onClose,
}: {
  dish: KdsTicketLineDto;
  stationId: string | undefined;
  crew: readonly KitchenCrewMember[];
  pendingByCook: ReadonlyMap<string, number>;
  onPick: (employeeId: string) => void;
  onClose: () => void;
}) {
  const people = crew.filter((person) => person.employeeId !== dish.takenByEmployeeId);
  const { here, others } = groupCrewByKitchen(people, stationId ?? "");
  const describe = (person: KitchenCrewMember) => {
    const pending = pendingByCook.get(person.employeeId) ?? 0;
    return pending === 0 ? "Libre" : `${pending} por hacer`;
  };
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent data-theme="spatial-dark" className="max-w-lg">
        <DialogHeader>
          <DialogTitle>¿Quién lo hará?</DialogTitle>
          <DialogDescription>{dish.productNameSnapshot}</DialogDescription>
        </DialogHeader>
        <div className="mt-4 flex max-h-[60dvh] flex-col gap-4 overflow-y-auto p-1">
          <CrewButtons
            label="Hoy en esta cocina"
            people={here}
            describe={describe}
            onPick={onPick}
          />
          <CrewButtons
            label={here.length > 0 ? "Los demás" : "Personal de cocina"}
            people={others}
            describe={describe}
            onPick={onPick}
          />
          {people.length === 0 ? (
            <p className="text-base text-[var(--ink-secondary)]">
              No hay nadie más en la cocina. Agrega al personal en Equipo.
            </p>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
