"use client";

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@dolphin/ui";
import { ALL_STATIONS } from "./kds-station-view";
import type { KdsStationDto } from "./types";

/** Asked after the PIN of a cook whose manager did not assign a kitchen. */
export function KdsStationChooser({
  open,
  stations,
  onChoose,
}: {
  open: boolean;
  stations: readonly KdsStationDto[];
  onChoose: (stationId: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onChoose(ALL_STATIONS)}>
      <DialogContent data-theme="spatial-dark" className="max-w-sm">
        <DialogHeader>
          <DialogTitle>¿En qué cocina estás hoy?</DialogTitle>
          <DialogDescription>Verás solo los platillos de esa cocina.</DialogDescription>
        </DialogHeader>
        <div className="mt-4 flex flex-col gap-2">
          {stations.map((station) => (
            <Button
              key={station.id}
              type="button"
              variant="glass"
              size="lg"
              className="w-full"
              onClick={() => onChoose(station.id)}
            >
              {station.name}
            </Button>
          ))}
          <Button
            type="button"
            variant="ghost"
            className="w-full"
            onClick={() => onChoose(ALL_STATIONS)}
          >
            Ver todas
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
