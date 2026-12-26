import { cooksHoldDishes, isKitchenLineDone } from "@/lib/kitchen-lines";
import type { KitchenCrewMember } from "@/lib/kitchen-crew";
import type { KdsStationDto, KdsTicketDto, KdsTicketLineDto } from "./types";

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

export type DishHolder = "free" | "mine" | "other";

/** Who has a dish, in kitchens where each cook has their own. Null in the other kitchens. */
export function getDishHolder(
  line: KdsTicketLineDto,
  screen: {
    stationId: string | undefined;
    stations: readonly KdsStationDto[];
    operatorId: string | null;
    isOnline: boolean;
  },
): DishHolder | null {
  const stationId = line.stationId ?? screen.stationId;
  const station = screen.stations.find((candidate) => candidate.id === stationId);
  if (!cooksHoldDishes(station?.workMode)) return null;
  // Taking needs a connection. Without one the cook finishes the dish directly and it counts as theirs.
  if (line.takenByEmployeeId === null) return screen.isOnline ? "free" : "mine";
  return line.takenByEmployeeId === screen.operatorId ? "mine" : "other";
}

export interface TicketTasks {
  /** Dishes nobody has taken yet. */
  takeLineIds: string[];
  /** What "Marcar listo" finishes on this screen. */
  finishLineIds: string[];
  /** Everything pending here is in someone else's hands. */
  isOthersWork: boolean;
}

export function getTicketTasks(
  lines: readonly KdsTicketLineDto[],
  targetLineIds: readonly string[],
  holderOf: (line: KdsTicketLineDto) => DishHolder | null,
): TicketTasks {
  const isPending = (line: KdsTicketLineDto) => !isKitchenLineDone(line);
  const pending = lines.filter(isPending);
  return {
    takeLineIds: pending.filter((line) => holderOf(line) === "free").map((line) => line.id),
    finishLineIds: lines
      .filter((line) => {
        if (!targetLineIds.includes(line.id)) return false;
        const holder = holderOf(line);
        return !isPending(line) || holder === null || holder === "mine";
      })
      .map((line) => line.id),
    isOthersWork: pending.length > 0 && pending.every((line) => holderOf(line) === "other"),
  };
}

/** Dishes each cook still has to finish in the whole branch. */
export function countPendingDishes(tickets: readonly KdsTicketDto[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const line of tickets.flatMap((ticket) => ticket.lines)) {
    if (!line.takenByEmployeeId || isKitchenLineDone(line)) continue;
    const units = line.qty - line.completedQty;
    counts.set(line.takenByEmployeeId, (counts.get(line.takenByEmployeeId) ?? 0) + units);
  }
  return counts;
}
