import { describe, expect, it } from "vitest";
import {
  parseCostCents,
  resolveMaxQty,
  seedItemDraft,
  toItemInput,
} from "@/components/inventory/item-draft";
import type { StorageZoneDto, UomDto } from "@/components/inventory/types";
import { upsertInventoryItemSchema } from "@/schemas/inventory";

const ORG = "00000000-0000-4000-8000-00000000000";
const UOMS = [
  { id: `${ORG}1`, symbol: "g", name: "Gramo" },
  { id: `${ORG}2`, symbol: "kg", name: "Kilogramo" },
] as UomDto[];
const ZONES = [{ id: `${ORG}3`, name: "Bodega", isDefaultStock: true }] as StorageZoneDto[];

describe("item draft", () => {
  it("starts in kilos, so the price of each one keeps its cents", () => {
    const draft = seedItemDraft(null, UOMS, ZONES);
    expect(draft.stockUomId).toBe(UOMS[1]?.id);
    expect(draft.purchaseUomId).toBe(UOMS[1]?.id);
  });

  it("with only a name and what there is today, it is ready to save", () => {
    const draft = {
      ...seedItemDraft(null, UOMS, ZONES),
      name: "Aguacate",
      initialQty: "12",
      unitCostPesos: "38.50",
    };
    const input = toItemInput(draft, null, parseCostCents(draft.unitCostPesos) ?? 0);
    expect(input.initialStock).toEqual({ zoneId: ZONES[0]?.id, quantity: "12", unitCostCents: 3850 });
    expect(input.reorderRule).toBeNull();
    expect(upsertInventoryItemSchema.safeParse(input).success).toBe(true);
  });

  it("buys up to twice the minimum when nobody wrote a maximum", () => {
    expect(resolveMaxQty("4", "")).toBe("8");
    expect(resolveMaxQty("4", "10")).toBe("10");
  });

  it("reads amounts and refuses what is not one", () => {
    expect(parseCostCents("$1,250.5")).toBe(125050);
    expect(parseCostCents("")).toBe(0);
    expect(parseCostCents("caro")).toBeNull();
  });
});
