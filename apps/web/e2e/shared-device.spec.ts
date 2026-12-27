import { expect, test } from "@playwright/test";
import { attachErrorCollectors, signUp } from "./helpers";

test("equipment set up as the register always opens on the register", async ({ page }) => {
  test.setTimeout(60_000);
  const { pageErrors } = attachErrorCollectors(page);
  await signUp(page);

  await page.goto("/app/configuracion/este-equipo");
  await expect(
    page.getByRole("heading", { name: "¿Para qué se va a usar este equipo?" }),
  ).toBeVisible();
  await page.getByRole("radio", { name: /^Caja/ }).check();
  await page.getByRole("button", { name: "Guardar y abrir Caja" }).click();

  // The owner's session ends here: from now on each person signs in with a PIN.
  await expect(page).toHaveURL(/\/pos\/entrar$/, { timeout: 15_000 });
  await page.goto("/");
  await expect(page).toHaveURL(/\/pos\/entrar$/);
  for (const digit of ["4", "2", "8", "6"]) {
    await page.getByRole("button", { name: digit, exact: true }).click();
  }
  await page.getByRole("button", { name: "Entrar con PIN" }).click();
  await expect(page).toHaveURL(/\/pos$/, { timeout: 15_000 });
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
    "href",
    "/manifest-caja.json",
  );
  expect(pageErrors).toEqual([]);
});
