import { describe, expect, it } from "vitest";
import { HealthCheckInputSchema, newId } from "./index";

describe("@dolphin/db", () => {
  it("generates cuid2 IDs and parses health check payloads", () => {
    expect(newId().length).toBeGreaterThan(10);
    expect(HealthCheckInputSchema.parse({}).status).toBe("ok");
  });
});
