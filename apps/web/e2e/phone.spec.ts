import { expect, test } from "@playwright/test";
import { attachErrorCollectors, signUp } from "./helpers";

test.use({ viewport: { width: 393, height: 660 }, isMobile: true, hasTouch: true });

test("an owner arranges the tables and makes the ordering page theirs from a phone", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const { pageErrors } = attachErrorCollectors(page);
  await signUp(page);

  await test.step("adds a table and moves it", async () => {
    await page.goto("/app/mesas");
    await page.getByRole("button", { name: "Nueva mesa" }).tap();
    await page.getByRole("dialog").getByRole("button", { name: "Guardar mesa" }).tap();
    await expect(page.getByRole("dialog")).toBeHidden();

    await page.getByRole("button", { name: "Más opciones" }).tap();
    await page.getByRole("menuitem", { name: "Editar plano" }).tap();
    const table = page.locator("button[aria-pressed]").filter({ hasText: "Mesa 1" });
    const top = () => table.evaluate((button: HTMLElement) => button.offsetTop);
    const before = await top();
    await table.tap();
    await page.getByRole("button", { name: /^Poner/ }).last().tap();
    await expect.poll(top).toBeGreaterThan(before);
    await expect(page.getByText("Arrastra cada mesa a su lugar", { exact: false })).toBeVisible();

    await page.reload();
    await page.getByRole("button", { name: "Más opciones" }).tap();
    await page.getByRole("menuitem", { name: "Editar plano" }).tap();
    // Still in its new place.
    await expect.poll(top).toBeGreaterThan(before);
  });

  const slug = `fonda-${Date.now()}`;
  await test.step("chooses its link and its look", async () => {
    await page.goto("/app/configuracion/tienda");
    await page.getByRole("switch", { name: /Recibir pedidos en línea/ }).tap();
    await expect(page.getByText("Tu página ya recibe pedidos")).toBeVisible();
    await page.getByRole("button", { name: "Cambiar", exact: true }).tap();
    await page.locator("#cfg-slug").fill(slug);
    await expect(page.getByText("Está libre")).toBeVisible();
    await page.getByRole("button", { name: "Guardar enlace" }).tap();
    await expect(page.getByText("Enlace cambiado")).toBeVisible();

    await page.getByRole("tab", { name: "Diseño" }).tap();
    await page.getByRole("radio", { name: "Azul marino" }).check({ force: true });
    await page.getByLabel("Nombre que ven tus clientes").fill("Fonda Lupita");
    await page.getByLabel("Aviso").fill("Hoy hay pozole");
    await page.getByRole("button", { name: "Guardar", exact: true }).tap();
    await expect(page.getByText("Tu página quedó guardada")).toBeVisible();
  });

  await test.step("a customer sees it", async () => {
    await page.goto(`/r/${slug}`);
    await expect(page.getByRole("heading", { name: "Fonda Lupita" })).toBeVisible();
    await expect(page.getByText("Hoy hay pozole")).toBeVisible();
    await expect(page.locator("main")).toHaveAttribute("data-brand", "marino");
  });
  expect(pageErrors).toEqual([]);
});
