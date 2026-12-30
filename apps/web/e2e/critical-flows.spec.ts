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

    const primaryCta = page.locator('a[href="/socios-fundadores"]').first();
    await expect(primaryCta).toBeVisible();
    await expect(primaryCta).toBeInViewport();

    for (const legalPath of ["/terminos", "/privacidad", "/datos-del-restaurante"]) {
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

  test("each app asks unknown devices to sign in under its own address", async ({
    page,
  }) => {
    for (const protectedRoute of PROTECTED_ROUTES) {
      await page.goto(protectedRoute, { waitUntil: "domcontentloaded" });
      await expect(page).toHaveURL(new RegExp(`${protectedRoute}/entrar$`));
      await expect(
        page.getByRole("heading", { name: "Entra a tu restaurante" }),
      ).toBeVisible();
    }
    await page.goto("/reloj", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/login$/);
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
  test("announces invoicing as coming soon and offers no invoice form", async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachErrorCollectors(page);

    const response = await page.goto("/factura?ticket=CM001&pin=9999", {
      waitUntil: "domcontentloaded",
    });
    expect(response?.status()).toBe(200);

    await expect(
      page.getByRole("heading", { name: /autofacturación estará disponible próximamente/i }),
    ).toBeVisible();
    await expect(page.locator('input[name="ticketCode"]')).toHaveCount(0);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
