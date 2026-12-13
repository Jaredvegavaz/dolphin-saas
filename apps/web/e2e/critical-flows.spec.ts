import { expect, test } from "@playwright/test";
import {
  assertNoLeakedSecrets,
  attachErrorCollectors,
  isJsonRecord,
} from "./helpers";

const PROTECTED_ROUTES = [
  "/app",
  "/pos",
  "/cocina",
  "/meseros",
  "/reloj",
] as const;

test.describe("Public & Security", () => {
  test("landing page renders cleanly above the fold and legal pages return 200", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    const homeResponse = await page.goto("/", { waitUntil: "domcontentloaded" });
    expect(homeResponse?.status()).toBe(200);

    const headline = page.locator("h1").first();
    await expect(headline).toBeVisible();
    await expect(headline).toBeInViewport();

    const primaryCta = page.locator('a[href="/registro"]').first();
    await expect(primaryCta).toBeVisible();
    await expect(primaryCta).toBeInViewport();

    for (const legalPath of ["/terminos", "/privacidad"]) {
      const legalResponse = await page.goto(legalPath, {
        waitUntil: "domcontentloaded",
      });
      expect(legalResponse?.status(), `Expected 200 on ${legalPath}`).toBe(200);
      await expect(page.locator("h1").first()).toBeVisible();
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("/api/health returns 200 ok:true and nosniff security header", async ({
    request,
  }) => {
    const response = await request.get("/api/health");
    expect(response.status()).toBe(200);
    expect(response.headers()["x-content-type-options"]).toBe("nosniff");

    const body: unknown = await response.json();
    expect(isJsonRecord(body)).toBe(true);
    if (isJsonRecord(body)) {
      expect(body.ok).toBe(true);
    }
  });

  test("unauthenticated visits to protected routes redirect to /login", async ({
    page,
  }) => {
    for (const protectedRoute of PROTECTED_ROUTES) {
      await page.goto(protectedRoute, { waitUntil: "domcontentloaded" });
      await expect(page).toHaveURL(/\/login(?:\?|$)/);
      await expect(
        page.getByRole("heading", { name: "Iniciar sesión" }),
      ).toBeVisible();
    }
  });

  test("anti-IDOR order tracking route rejects invalid tokens with 404", async ({
    page,
    request,
  }) => {
    const invalidPath = "/r/casa-marea-roma/pedido/invalid-token-123";

    const apiResponse = await request.get(invalidPath);
    expect(apiResponse.status()).toBe(404);

    const pageResponse = await page.goto(invalidPath, {
      waitUntil: "domcontentloaded",
    });
    expect(pageResponse?.status()).toBe(404);
    assertNoLeakedSecrets(await page.content());
  });
});

test.describe("Public Storefront (/r/casa-marea-roma)", () => {
  test("loads seeded menu without secret leaks, validates CP 06700, and adds dish to cart", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    const response = await page.goto("/r/casa-marea-roma", {
      waitUntil: "domcontentloaded",
    });
    expect(response?.status()).toBe(200);

    await expect(
      page.getByRole("heading", { name: "Casa Marea Demo" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Tostadas de Atún Sellado" }),
    ).toBeVisible();

    const html = await page.content();
    assertNoLeakedSecrets(html);

    await page.getByRole("button", { name: "A domicilio" }).click();
    const postalInput = page.getByLabel("Código postal para entrega", {
      exact: true,
    });
    await postalInput.fill("06700");
    await page.getByRole("button", { name: "Verificar", exact: true }).click();

    await expect(
      page.locator("main").getByText(/Roma \/ Condesa/).first(),
    ).toBeVisible();

    await page
      .getByRole("button", { name: "Agregar Tostadas de Atún Sellado" })
      .click();

    const viewOrderButton = page.getByRole("button", { name: "Ver pedido" });
    await expect(viewOrderButton).toBeVisible();
    await viewOrderButton.click();

    await expect(
      page.getByRole("heading", { name: "Tu pedido" }),
    ).toBeVisible();
    await expect(
      page.getByRole("dialog").getByText("Tostadas de Atún Sellado").first(),
    ).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});

test.describe("Public Self-Invoicing (/factura)", () => {
  test("loads portal and cleanly rejects wrong ticket/PIN without leaking tenant data", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    const response = await page.goto("/factura", {
      waitUntil: "domcontentloaded",
    });
    expect(response?.status()).toBe(200);

    await expect(
      page.getByRole("heading", { name: /Ingresa el código y PIN/i }),
    ).toBeVisible();

    await page.locator('input[name="ticketCode"]').fill("CM001");
    await page.locator('input[name="pinCode"]').fill("9999");
    await page.locator('input[name="totalPesos"]').fill("123.45");
    await page.getByRole("button", { name: "Buscar ticket" }).click();

    const alert = page
      .locator("main")
      .getByRole("alert")
      .filter({ hasText: /No encontramos un ticket/i });
    await expect(alert).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Datos fiscales del receptor" }),
    ).toHaveCount(0);

    const html = await page.content();
    assertNoLeakedSecrets(html, [
      "Casa Marea",
      "Roma Norte",
      "Operadora Gastronómica",
    ]);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
