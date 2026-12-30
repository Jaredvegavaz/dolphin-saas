import { describe, expect, it } from "vitest";
import { loginSchema, registerSchema } from "../auth";
import { createBranchSchema } from "../branch";
import {
  createEmployeeSchema,
  resetEmployeePinSchema,
  switchOperatorPinSchema,
} from "../employee";
import { onboardingSchema, slugifyRestaurant } from "../onboarding";

describe("auth schemas", () => {
  it("normalizes email casing on login", () => {
    const parsed = loginSchema.parse({
      email: "  Sofia@CasaMarea.MX ",
      password: "Password123!",
    });
    expect(parsed.email).toBe("sofia@casamarea.mx");
  });

  it("rejects mismatched confirmation password on register", () => {
    const res = registerSchema.safeParse({
      fullName: "Ana García",
      email: "ana@restaurante.mx",
      password: "Password123!",
      confirmPassword: "Password999!",
    });
    expect(res.success).toBe(false);
  });

  it("does not create an account without accepting the terms", () => {
    const input = {
      fullName: "Ana García",
      email: "ana@restaurante.mx",
      password: "Password123!",
      confirmPassword: "Password123!",
      invitationCode: "ABCD-1234",
    };
    expect(registerSchema.safeParse({ ...input, acceptsTerms: false }).success).toBe(false);
    expect(registerSchema.safeParse({ ...input, acceptsTerms: true }).success).toBe(true);
  });
});

describe("onboarding schemas", () => {
  it("slugifies accented restaurant names cleanly", () => {
    expect(slugifyRestaurant("Tacos El Güero — Roma Norte!")).toBe(
      "tacos-el-guero-roma-norte",
    );
  });

  it("accepts a complete onboarding payload", () => {
    const res = onboardingSchema.safeParse({
      restaurantName: "Casa Marea",
      serviceStyles: ["tables"],
      locationName: "Roma Norte",
      postalCode: "06700",
      taxZone: "GENERAL_16",
      address: "Colima 148, CDMX",
      managerPin: "1234",
    });
    expect(res.success).toBe(true);
  });

  it("rejects non-5-digit postal codes and short PINs", () => {
    const res = onboardingSchema.safeParse({
      restaurantName: "Casa Marea",
      serviceStyles: ["tables"],
      locationName: "Tijuana",
      postalCode: "2201",
      taxZone: "BORDER_8",
      managerPin: "12",
    });
    expect(res.success).toBe(false);
  });
});

describe("branch & employee schemas", () => {
  it("validates branch creation with Mexican border tax zone", () => {
    const res = createBranchSchema.safeParse({
      name: "Tijuana Frontera",
      postalCode: "22014",
      taxZone: "BORDER_8",
    });
    expect(res.success).toBe(true);
  });

  it("validates employee creation and PIN rules", () => {
    expect(
      createEmployeeSchema.safeParse({
        fullName: "Valeria Cruz",
        posRole: "CASHIER",
        locationId: "loc_123",
        pin: "234567",
      }).success,
    ).toBe(true);

    expect(
      createEmployeeSchema.safeParse({
        fullName: "Valeria Cruz",
        posRole: "CASHIER",
        locationId: "loc_123",
        pin: "12ab",
      }).success,
    ).toBe(false);

    expect(
      resetEmployeePinSchema.safeParse({
        employeeId: "emp_123",
        pin: "4321",
      }).success,
    ).toBe(true);

    expect(
      switchOperatorPinSchema.safeParse({
        pin: "123",
      }).success,
    ).toBe(false);
  });
});
