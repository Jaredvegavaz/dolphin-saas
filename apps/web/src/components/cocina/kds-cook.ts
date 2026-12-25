import { isKitchenLineDone } from "@/lib/kitchen-lines";
import type { KitchenCrewMember } from "@/lib/kitchen-crew";
import type { KdsStationDto, KdsTicketLineDto } from "./types";

/** The kitchen that wants a name before finishing these dishes, and which ones it cooked. */
export function findKitchenAskingCook(
  lines: readonly KdsTicketLineDto[],
  screenStationId: string | undefined,
  stations: readonly KdsStationDto[],
): { station: KdsStationDto; lines: KdsTicketLineDto[] } | null {
  const named = stations.filter((station) => station.workMode === "TEAM_NAMED");
  const stationIdOf = (line: KdsTicketLineDto) => line.stationId ?? screenStationId;
  const asking = lines.filter(
    (line) =>
      !isKitchenLineDone(line) && named.some((station) => station.id === stationIdOf(line)),
  );
  const station = named.find((candidate) => asking.some((l) => stationIdOf(l) === candidate.id));
  return station ? { station, lines: asking } : null;
}

/** Whoever works in that kitchen today goes first. */
export function groupCrewByKitchen(
  crew: readonly KitchenCrewMember[],
  stationId: string,
): { here: KitchenCrewMember[]; others: KitchenCrewMember[] } {
  return {
    here: crew.filter((person) => person.stationId === stationId),
    others: crew.filter((person) => person.stationId !== stationId),
  };
}
