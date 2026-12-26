import { describe, expect, it } from "vitest";
import { parsePrintDeviceConfig } from "../print-device";

describe("parsePrintDeviceConfig", () => {
  it("reads the printers connected to this device", () => {
    const saved = {
      deviceId: "web-1",
      printerIds: ["a", 7],
      usbByPrinter: { a: { vendorId: 1, productId: 2, serialNumber: "X" }, b: { vendorId: "1" } },
    };
    expect(parsePrintDeviceConfig(JSON.stringify(saved))).toEqual({
      deviceId: "web-1",
      printerIds: ["a"],
      usbByPrinter: { a: { vendorId: 1, productId: 2, serialNumber: "X" } },
    });
  });

  it("prints nothing when there is nothing readable", () => {
    for (const raw of [null, "", "{", "[]", "null", "3"]) {
      expect(parsePrintDeviceConfig(raw).printerIds).toEqual([]);
    }
  });
});
