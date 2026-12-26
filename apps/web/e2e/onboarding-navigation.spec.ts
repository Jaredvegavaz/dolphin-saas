import { expect, test } from "@playwright/test";
import { attachErrorCollectors, createInvitation } from "./helpers";

const APP_MODULES = [
  "/app/menu",
  "/app/mesas",
  "/app/inventario",
  "/app/compras",
  "/app/clientes",
  "/app/finanzas",
  "/app/asistencia",
  "/app/equipo",
] as const;

test.describe("SaaS Signup -> Onboarding -> App Shell -> Modules", () => {
  test("registers new owner, completes 3-step onboarding, and navigates all core modules", async ({
    page,
  }) => {
    const { pageErrors } = attachErrorCollectors(page);

    const uniqueSuffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const ownerEmail = `e2e-${uniqueSuffix}@dolphin.test`;
    const restaurantName = `Taqueria E2E ${uniqueSuffix}`;
    const expectedSlug = `taqueria-e2e-${uniqueSuffix}`;

    const registerResponse = await page.goto("/registro", {
      waitUntil: "domcontentloaded",
    });
    expect(registerResponse?.status()).toBe(200);

    const invitationCode = await createInvitation(ownerEmail);
    await page.locator('input[name="invitationCode"]').fill(invitationCode);
    await page.locator('input[name="fullName"]').fill("Owner E2E Dolphin");
    await page.locator('input[name="email"]').fill(ownerEmail);
    await page.locator('input[name="password"]').fill("DolphinE2e!2026");
    await page.locator('input[name="confirmPassword"]').fill("DolphinE2e!2026");
    await page.getByRole("button", { name: "Registrarme" }).click();

    await expect(page).toHaveURL(/\/onboarding$/, { timeout: 15_000 });
    await expect(
      page.getByRole("heading", { name: /configuremos tu restaurante/i }),
    ).toBeVisible();

    await page.getByPlaceholder("Ej. Tacos El Güero").fill(restaurantName);
    await expect(page.getByPlaceholder("tacos-el-guero")).toHaveValue(
      expectedSlug,
    );
    await page.getByRole("button", { name: "Siguiente" }).click();

    await page
      .getByPlaceholder("Ej. Sucursal Roma Norte")
      .fill("Sucursal Centro E2E");
    await page.getByPlaceholder("06700").fill("06700");
    await page.getByRole("button", { name: /General · IVA 16%/ }).click();
    await page
      .getByPlaceholder("Calle, número, colonia y ciudad")
      .fill("Av. Paseo de la Reforma 100");
    await page.getByRole("button", { name: "Siguiente" }).click();

    await expect(
      page.getByRole("heading", { name: "Define tu PIN de gerente" }),
    ).toBeVisible();
    for (const digit of ["4", "2", "8", "6"]) {
      await page.getByRole("button", { name: digit, exact: true }).click();
    }
    await page.getByRole("button", { name: "Finalizar configuración" }).click();

    await expect(page).toHaveURL(/\/app$/, { timeout: 15_000 });
    await expect(
      page.locator("header").getByText(restaurantName, { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Sucursal Centro E2E" }),
    ).toBeVisible();

    for (const modulePath of APP_MODULES) {
      const moduleResponse = await page.goto(modulePath, {
        waitUntil: "domcontentloaded",
      });
      expect(
        moduleResponse?.status(),
        `Expected HTTP 200 on ${modulePath}`,
      ).toBe(200);
      await expect(page).toHaveURL(new RegExp(`${modulePath}$`));
      await expect(page.locator("main").first()).toBeVisible();
    }

    await page.goto("/app/finanzas", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Reporte de ventas" }).click();
    await page.getByRole("button", { name: "Descargar reporte" }).click();
    await expect(
      page.getByText("No hay ventas cobradas en ese periodo"),
    ).toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});
