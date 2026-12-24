import { describe, expect, it } from "vitest";
import { displayRecipeName } from "@/components/inventory/recipe-name";

describe("displayRecipeName", () => {
  it("replaces only the old default prefix", () => {
    expect(displayRecipeName("Escandallo Guacamole")).toBe("Receta de Guacamole");
    expect(displayRecipeName("Salsa Escandallo")).toBe("Salsa Escandallo");
    expect(displayRecipeName("Escandallo")).toBe("Escandallo");
  });
});
