import { describe, expect, it } from "vitest";
import {
  findKitchenAskingCook,
  getDishHolder,
  getTicketTasks,
  groupCrewByKitchen,
} from "../kds-cook";
import type { KdsStationDto, KdsTicketLineDto } from "../types";

const STATIONS: KdsStationDto[] = [
  { id: "cold", name: "Fría", workMode: "TEAM" },
  { id: "hot", name: "Caliente", workMode: "TEAM_NAMED" },
];

const line = (stationId: string | null, completedQty = 0) =>
  ({ stationId, qty: 1, completedQty, kdsItemStatus: "IN_PREP" }) as KdsTicketLineDto;

describe("findKitchenAskingCook", () => {
  it("asks only for dishes of a kitchen that works with names", () => {
    expect(findKitchenAskingCook([line("cold")], undefined, STATIONS)).toBeNull();
    const taco = line("hot");
    expect(findKitchenAskingCook([line("cold"), taco], undefined, STATIONS)).toEqual({
      station: STATIONS[1],
      lines: [taco],
    });
  });

  it("uses the screen's kitchen for a dish without one", () => {
    expect(findKitchenAskingCook([line(null)], "hot", STATIONS)?.station.id).toBe("hot");
    expect(findKitchenAskingCook([line(null)], undefined, STATIONS)).toBeNull();
  });

  it("does not ask again for a finished dish", () => {
    expect(findKitchenAskingCook([line("hot", 1)], "hot", STATIONS)).toBeNull();
  });
});

it("puts whoever works in that kitchen today first", () => {
  const luis = { employeeId: "1", name: "Luis", stationId: "hot" };
  const beto = { employeeId: "2", name: "Beto", stationId: null };
  expect(groupCrewByKitchen([beto, luis], "hot")).toEqual({ here: [luis], others: [beto] });
});

describe("dishes each cook takes", () => {
  const stations: KdsStationDto[] = [{ id: "bar", name: "Barra", workMode: "SELF_ASSIGN" }];
  const screen = { stationId: undefined, stations, operatorId: "luis", isOnline: true };
  const dish = (id: string, takenByEmployeeId: string | null, completedQty = 0) =>
    ({ ...line("bar", completedQty), id, takenByEmployeeId }) as KdsTicketLineDto;

  it("tells free dishes from one's own and other people's", () => {
    expect(getDishHolder(dish("a", null), screen)).toBe("free");
    expect(getDishHolder(dish("a", "luis"), screen)).toBe("mine");
    expect(getDishHolder(dish("a", "beto"), screen)).toBe("other");
    expect(getDishHolder({ ...dish("a", null), stationId: null }, screen)).toBeNull();
  });

  it("lets a cook finish a free dish without connection", () => {
    expect(getDishHolder(dish("a", null), { ...screen, isOnline: false })).toBe("mine");
  });

  it("finishes one's own dishes only", () => {
    const lines = [dish("mine", "luis"), dish("other", "beto"), dish("free", null)];
    const tasks = getTicketTasks(lines, ["mine", "other", "free"], (l) => getDishHolder(l, screen));
    expect(tasks).toEqual({ takeLineIds: ["free"], finishLineIds: ["mine"], isOthersWork: false });
  });
});
