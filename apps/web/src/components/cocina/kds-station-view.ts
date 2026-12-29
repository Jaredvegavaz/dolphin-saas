import { isHeldLine, isKitchenLineDone } from "@/lib/kitchen-lines";
import { getTicketAllergyState } from "./kds-domain-adapter";
import type { KdsStationDto, KdsTicketDto, KdsTicketLineDto } from "./types";

/** The screen that shows every kitchen, for the chef. */
export const ALL_STATIONS = "ALL";

/** Remembers, per device, which kitchen this screen belongs to. */
export const STATION_COOKIE = "dolphin_kds_station";

/** Cookie value while a cook without an assigned kitchen has not picked one. */
export const ASK_STATION = "ASK";

export interface KdsStationTicket {
  /** The whole order, used for the allergy and the order's state. */
  ticket: KdsTicketDto;
  /** What this kitchen sees: its dishes plus the ones without a kitchen. */
  lines: KdsTicketLineDto[];
  /** Without the courses the table has not asked for yet: what can be cooked now. */
  askedLines: KdsTicketLineDto[];
  /** What "Marcar listo" finishes. */
  targetLineIds: string[];
  /** Other kitchens that have not finished. */
  waitingFor: string[];
  phase: "cooking" | "waiting" | "ready" | "elsewhere";
}

export function resolveStationId(
  requested: string | null | undefined,
  stations: readonly KdsStationDto[],
): string {
  return stations.some((station) => station.id === requested) ? requested! : ALL_STATIONS;
}

export function viewTicketFromStation(
  ticket: KdsTicketDto,
  stationId: string,
  stations: readonly KdsStationDto[],
): KdsStationTicket {
  const showsAll = stationId === ALL_STATIONS;
  const lines = showsAll
    ? ticket.lines
    : ticket.lines.filter((line) => line.stationId === stationId || line.stationId === null);
  const asked = ticket.lines.filter((line) => !isHeldLine(line, ticket.lines));
  const askedLines = lines.filter((line) => asked.includes(line));
  const pending = askedLines.filter((line) => !isKitchenLineDone(line));
  const ownPending = pending.filter((line) => showsAll || line.stationId === stationId);
  const waitingFor = stations
    .filter(
      (station) =>
        station.id !== stationId &&
        asked.some((line) => line.stationId === station.id && !isKitchenLineDone(line)),
    )
    .map((station) => station.name);

  const isOpen = ticket.kdsStatus === "PENDING" || ticket.kdsStatus === "IN_PREP";
  const needsAttention =
    pending.length > 0 ||
    // Everything was ticked one by one: someone still has to announce the order.
    asked.every(isKitchenLineDone) ||
    getTicketAllergyState(ticket).blocked;

  return {
    ticket,
    lines,
    askedLines,
    // A dish without a kitchen is on every screen, so it is finished apart from the kitchen's own.
    targetLineIds: (
      ownPending.length > 0 ? ownPending : pending.length > 0 ? pending : askedLines
    ).map(
      (line) => line.id,
    ),
    waitingFor,
    phase:
      askedLines.length === 0 || ticket.kdsStatus === "DELIVERED"
        ? "elsewhere"
        : !isOpen
          ? "ready"
          : needsAttention
            ? "cooking"
            : "waiting",
  };
}

/** Dishes this kitchen sends back to preparation: its own when it has any. */
export function getRecallLineIds(view: KdsStationTicket, stationId: string): string[] | undefined {
  if (stationId === ALL_STATIONS) return undefined;
  const own = view.lines.filter((line) => line.stationId === stationId);
  return (own.length > 0 ? own : view.lines).map((line) => line.id);
}
