import { expect, type Page } from "@playwright/test";
import { issueRegistrationInvitation } from "../src/lib/registration-invitation";

export interface PageErrorCollector {
  consoleErrors: string[];
  pageErrors: string[];
}

/**
 * Attaches listeners before navigation to capture browser console errors
 * and uncaught runtime exceptions without using `any`.
 */
export function attachErrorCollectors(page: Page): PageErrorCollector {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on("console", (message) => {
    if (message.type() === "error") {
      consoleErrors.push(message.text());
    }
  });

  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });

  return { consoleErrors, pageErrors };
}

export function isJsonRecord(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export const TENANT_SECRET_LEAK_MARKERS: readonly string[] = [
  "CME240101AB1",
  "cm-roma-delivery-webhook-secret-demo",
  "whsec_",
  "pinHash",
  "passwordHash",
  "DATABASE_URL",
  "BETTER_AUTH_SECRET",
];

export function assertNoLeakedSecrets(
  content: string,
  extraForbidden: readonly string[] = [],
): void {
  for (const token of [...TENANT_SECRET_LEAK_MARKERS, ...extraForbidden]) {
    expect(content, `Unexpected leaked marker "${token}"`).not.toContain(token);
  }
}

/** Accounts need a code; needs the DATABASE_URL of the app under test. */
export function createInvitation(email: string): Promise<string> {
  return issueRegistrationInvitation(email);
}

async function enterPin(page: Page): Promise<void> {
  for (const digit of ["4", "2", "8", "6"]) {
    await page.getByRole("button", { name: digit, exact: true }).click();
  }
}

/** Creates an owner with one branch that serves at tables; their manager PIN is 4286. */
export async function signUp(page: Page): Promise<{ restaurantName: string }> {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const email = `venta-${suffix}@dolphin.test`;
  const restaurantName = `Fonda ${suffix}`;
  const invitationCode = await createInvitation(email);
  const next = () => page.getByRole("button", { name: "Continuar" }).click();

  await page.goto("/registro");
  await page.locator('input[name="invitationCode"]').fill(invitationCode);
  await page.locator('input[name="fullName"]').fill("Dueña E2E");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill("DolphinE2e!2026");
  await page.locator('input[name="confirmPassword"]').fill("DolphinE2e!2026");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Registrarme" }).click();
  await expect(page).toHaveURL(/\/onboarding$/, { timeout: 15_000 });

  await expect(page.getByRole("heading", { name: "¿Cómo se llama tu restaurante?" })).toBeVisible();
  await page.getByPlaceholder("Ej. Tacos El Güero").fill(restaurantName);
  await next();
  await page.getByText("En mesas").click();
  await next();
  await page.getByPlaceholder("06700").fill("06700");
  await page.getByPlaceholder("Calle, número, colonia y ciudad").fill("Reforma 100");
  await next();
  await enterPin(page);
  await page.getByRole("button", { name: "Empezar" }).click();
  await expect(page).toHaveURL(/\/app$/, { timeout: 15_000 });
  return { restaurantName };
}
