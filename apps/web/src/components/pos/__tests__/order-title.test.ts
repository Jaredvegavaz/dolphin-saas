import { describe, expect, it } from "vitest";
import { getOrderTitle, getOrderTitleWithFolio } from "../order-title";

const base = { tableName: null, customerName: null, serviceType: "TAKEOUT" as const, dailyFolio: 8 };

describe("order titles", () => {
  it("prefers the table, then the customer, then the service", () => {
    expect(getOrderTitle({ ...base, tableName: "Mesa 4", customerName: "Ana" })).toBe("Mesa 4");
    expect(getOrderTitle({ ...base, customerName: "  Ana " })).toBe("Ana");
    expect(getOrderTitle({ ...base, customerName: " " })).toBe("Para llevar");
  });

  it("adds the short daily folio", () => {
    expect(getOrderTitleWithFolio({ ...base, tableName: "Mesa 4" })).toBe("Mesa 4 · #8");
  });
});
