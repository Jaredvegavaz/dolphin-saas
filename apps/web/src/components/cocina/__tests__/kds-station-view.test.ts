import { describe, expect, it } from "vitest";
import {
  ALL_STATIONS,
  getRecallLineIds,
  resolveStationId,
  viewTicketFromStation,
} from "../kds-station-view";
import { getTicketAllergyState } from "../kds-domain-adapter";
import type { KdsStationDto, KdsTicketDto, KdsTicketLineDto } from "../types";

const STATIONS: KdsStationDto[] = [
  { id: "cold", name: "Cocina fría", workMode: "TEAM" },
  { id: "hot", name: "Cocina caliente", workMode: "TEAM_NAMED" },
];

function line(id: string, stationId: string | null, done = false): KdsTicketLineDto {
  return {
    id,
    stationId,
    categoryName: null,
    comboName: null,
    productNameSnapshot: id,
    qty: 1,
    completedQty: done ? 1 : 0,
    kdsItemStatus: done ? "READY" : "IN_PREP",
    takenByEmployeeId: null,
    takenByName: null,
    modifiers: [],
    customerNote: null,
    kitchenNote: null,
    prepTimeMinutes: 8,
    hasMedicalAllergyWarning: false,
    allergenTags: [],
    courseName: null,
    courseFired: null,
  };
}

function ticket(lines: KdsTicketLineDto[], extra: Partial<KdsTicketDto> = {}): KdsTicketDto {
  return {
    id: "order",
    orderNumber: "A-1",
    dailyFolio: 1,
    ticketCode: "A1",
    state: "DRAFT",
    serviceType: "DINE_IN",
    source: "POS",
    tableId: null,
    tableName: "Mesa 1",
    tableNumber: 1,
    guestCount: 2,
    waiterName: null,
    customerName: null,
    customerNote: null,
    kitchenNote: null,
    hasAllergy: false,
    allergyAckAtIso: null,
    allergyAckByName: null,
    kdsStatus: "IN_PREP",
    claimedByName: null,
    claimedAtIso: null,
    prepStartedAtIso: null,
    readyAtIso: null,
    deliveredAtIso: null,
    createdAtIso: "2026-12-24T18:00:00.000Z",
    askedAtIso: "2026-12-24T18:00:00.000Z",
    updatedAtIso: "2026-12-24T18:00:00.000Z",
    lines,
    ...extra,
  };
}

describe("courses nobody has asked for yet", () => {
  const starter = { ...line("sopa", "hot"), courseName: "Entradas", courseFired: true };
  const main = { ...line("arrachera", "hot"), courseName: "Fuertes", courseFired: false };

  it("stay on the card but Lista only finishes what was asked for", () => {
    const view = viewTicketFromStation(ticket([starter, main]), "hot", STATIONS);
    expect(view.lines).toHaveLength(2);
    expect(view.askedLines.map(({ id }) => id)).toEqual(["sopa"]);
    expect(view.targetLineIds).toEqual(["sopa"]);
  });

  it("do not call a kitchen that only has those", () => {
    const order = ticket([starter, { ...main, stationId: "cold" }]);
    expect(viewTicketFromStation(order, "cold", STATIONS).phase).toBe("elsewhere");
    expect(viewTicketFromStation(order, "hot", STATIONS).waitingFor).toEqual([]);
  });

  it("are cooked as usual when no course has started", () => {
    const view = viewTicketFromStation(ticket([main]), "hot", STATIONS);
    expect(view.targetLineIds).toEqual(["arrachera"]);
  });
});

describe("viewTicketFromStation", () => {
  it("shows a kitchen its own dishes and who else is missing", () => {
    const view = viewTicketFromStation(
      ticket([line("ceviche", "cold"), line("tacos", "hot")]),
      "cold",
      STATIONS,
    );
    expect(view.lines.map((l) => l.id)).toEqual(["ceviche"]);
    expect(view.targetLineIds).toEqual(["ceviche"]);
    expect(view.waitingFor).toEqual(["Cocina caliente"]);
    expect(view.phase).toBe("cooking");
  });

  it("moves an order aside once this kitchen finished and another has not", () => {
    const order = ticket([line("ceviche", "cold", true), line("tacos", "hot")]);
    expect(viewTicketFromStation(order, "cold", STATIONS).phase).toBe("waiting");
    expect(viewTicketFromStation(order, "hot", STATIONS).phase).toBe("cooking");
    expect(viewTicketFromStation(order, ALL_STATIONS, STATIONS).phase).toBe("cooking");
  });

  it("does not show an order with nothing for this kitchen", () => {
    const order = ticket([line("tacos", "hot")]);
    expect(viewTicketFromStation(order, "cold", STATIONS).phase).toBe("elsewhere");
  });

  it("shows a dish without a kitchen everywhere, finished after the kitchen's own", () => {
    const order = ticket([line("ceviche", "cold"), line("nuevo", null)]);
    const cold = viewTicketFromStation(order, "cold", STATIONS);
    expect(cold.lines).toHaveLength(2);
    expect(cold.targetLineIds).toEqual(["ceviche"]);
    expect(viewTicketFromStation(order, "hot", STATIONS).targetLineIds).toEqual(["nuevo"]);
  });

  it("keeps an order with an unconfirmed allergy in front of every kitchen involved", () => {
    const order = ticket([line("ceviche", "cold", true), line("tacos", "hot")], {
      hasAllergy: true,
    });
    expect(viewTicketFromStation(order, "cold", STATIONS).phase).toBe("cooking");
    expect(
      viewTicketFromStation({ ...order, allergyAckAtIso: "2026-12-24T18:01:00.000Z" }, "cold", STATIONS)
        .phase,
    ).toBe("waiting");
  });

  it("keeps the order until someone announces it when dishes were ticked one by one", () => {
    const order = ticket([line("ceviche", "cold", true), line("tacos", "hot", true)]);
    const view = viewTicketFromStation(order, "cold", STATIONS);
    expect(view.phase).toBe("cooking");
    expect(view.targetLineIds).toEqual(["ceviche"]);
    expect(viewTicketFromStation({ ...order, kdsStatus: "READY" }, "cold", STATIONS).phase).toBe(
      "ready",
    );
  });

  it("recalls only this kitchen's dishes, and the whole order from the general screen", () => {
    const order = ticket([line("ceviche", "cold", true), line("nuevo", null, true)]);
    const cold = viewTicketFromStation(order, "cold", STATIONS);
    expect(getRecallLineIds(cold, "cold")).toEqual(["ceviche"]);
    expect(getRecallLineIds(cold, ALL_STATIONS)).toBeUndefined();
  });

  it("falls back to every kitchen when the remembered one is gone", () => {
    expect(resolveStationId("cold", STATIONS)).toBe("cold");
    expect(resolveStationId("deleted", STATIONS)).toBe(ALL_STATIONS);
    expect(resolveStationId(undefined, STATIONS)).toBe(ALL_STATIONS);
  });
});

describe("allergy shown to the kitchen", () => {
  const pickup = "Recoger en sucursal · Pago al recoger";

  it("never presents how an order is paid or collected as the allergy", () => {
    const { hasAllergy, alerts } = getTicketAllergyState(
      ticket([line("taco", "hot")], { hasAllergy: true, customerNote: pickup }),
    );
    expect(hasAllergy).toBe(true);
    expect(alerts).toEqual(["ALERGIA SIN DETALLE: CONFIRMA CON QUIEN TOMÓ EL PEDIDO"]);
    expect(
      getTicketAllergyState(ticket([line("taco", "hot")], { customerNote: pickup })).hasAllergy,
    ).toBe(false);
  });

  it("keeps only the allergy from the customer's note", () => {
    const { alerts } = getTicketAllergyState(
      ticket([line("taco", "hot")], { customerNote: `${pickup} · Alergia a nueces` }),
    );
    expect(alerts).toEqual(["ALERGIA A NUECES"]);
  });
});
