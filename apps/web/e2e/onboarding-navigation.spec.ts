import { expect, test } from "@playwright/test";
import { attachErrorCollectors, signUp } from "./helpers";

const DAY_ONE_SCREENS = [
  "/app/menu",
  "/app/mesas",
  "/app/pedidos",
  "/app/caja",
  "/app/equipo",
  "/app/configuracion",
] as const;

test("a new restaurant sees only what it uses and turns on the rest when it wants it", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const { pageErrors } = attachErrorCollectors(page);
  const { restaurantName } = await signUp(page);

  const sidebar = page.getByRole("complementary");
  await expect(sidebar.getByText(restaurantName, { exact: true })).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "Mesas" })).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "Inventario" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Vamos a tu primera venta" })).toBeVisible();

  for (const path of DAY_ONE_SCREENS) {
    const response = await page.goto(path, { waitUntil: "domcontentloaded" });
    expect(response?.status(), `Expected HTTP 200 on ${path}`).toBe(200);
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.locator("main").first()).toBeVisible();
  }

  await page.goto("/pos");
  await expect(page.getByRole("heading", { name: "Todavía no hay platillos" })).toBeVisible();

  await page.goto("/app/configuracion/funciones");
  await page.getByRole("switch", { name: "Inventario y compras" }).click();
  await expect(page.getByText("Listo, está en el menú, en Inventario")).toBeVisible();
  await sidebar.getByRole("link", { name: "Inventario" }).click();
  await expect(page.getByRole("heading", { name: "Inventario" })).toBeVisible();
  await page.goto("/app/compras");
  await expect(page.locator("main").first()).toBeVisible();

  expect(pageErrors).toEqual([]);
});
