import { expect, test, type Page } from "@playwright/test";
import { attachErrorCollectors, isJsonRecord, signUp } from "./helpers";

async function addPrinter(page: Page, name: string): Promise<void> {
  await page.goto("/app/impresoras");
  await page.getByRole("button", { name: "Nueva impresora" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").first().fill(name);
  await dialog.getByRole("button", { name: "Guardar" }).click();
  await expect(dialog).toBeHidden();
}

/** The device remembers its printers in the browser. */
async function readConnectedPrinterId(page: Page): Promise<string> {
  const raw = await page.evaluate(() => localStorage.getItem("dolphin_print_device"));
  const saved: unknown = JSON.parse(raw ?? "null");
  const ids = isJsonRecord(saved) && Array.isArray(saved.printerIds) ? saved.printerIds : [];
  expect(ids).toHaveLength(1);
  return String(ids[0]);
}

test("a new restaurant sells with a paper kitchen, from signup to the first bill", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const { pageErrors } = attachErrorCollectors(page);
  await signUp(page);
  await expect(page.getByRole("heading", { name: "Vamos a tu primera venta" })).toBeVisible();

  await test.step("adds a dish with only its name and price", async () => {
    await page.goto("/app/menu");
    await page.getByRole("button", { name: "Nuevo platillo" }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(/Nombre/).first().fill("Taco al pastor");
    await dialog.getByLabel(/Precio/).first().fill("25");
    await dialog.getByRole("button", { name: /^(Guardar|Crear)/ }).click();
    await expect(dialog).toBeHidden();
  });

  await test.step("switches its kitchen to paper", async () => {
    await addPrinter(page, "Barra");
    await addPrinter(page, "Cocina caliente");
    await page.goto("/app/cocinas");
    await page.getByRole("button", { name: /Todos los platillos/ }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("radio", { name: /^Impresora/ }).click();
    await dialog.getByRole("combobox").click();
    await page.getByRole("option", { name: "Cocina caliente" }).click();
    await dialog.getByRole("button", { name: "Guardar" }).click();
    await expect(dialog).toBeHidden();
  });

  await test.step("sends the order to its printer, not to the screen", async () => {
    await page.goto("/pos");
    await page.getByRole("button", { name: /Taco al pastor/ }).first().click();
    await page.getByRole("button", { name: /Enviar a cocina \(1\)/ }).click();
    await expect(page.getByText("Pedido enviado a cocina")).toBeVisible();
    await page.goto("/cocina");
    await expect(page.getByText("Tu cocina trabaja con impresora")).toBeVisible();
  });

  await test.step("prints only on the device that has that printer", async () => {
    const connect = (name: string) =>
      page
        .getByRole("group", { name })
        .getByRole("switch", { name: "Imprimir desde este equipo" });
    await page.goto("/app/impresoras");
    await connect("Barra").click();
    const barId = await readConnectedPrinterId(page);
    const other = await page.request.post("/api/print/jobs/claim", {
      data: { deviceId: "web-e2e", printerIds: [barId] },
    });
    expect(await other.json()).toMatchObject({ jobs: [] });

    await connect("Barra").click();
    await connect("Cocina caliente").click();
    await expect(async () => {
      await page.reload();
      await expect(page.getByText("Impreso", { exact: true })).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 15_000 });
  });

  await test.step("opens the register and charges", async () => {
    await page.goto("/app/caja");
    await page.locator("main").getByRole("button", { name: "Abrir caja" }).last().click();
    const openDialog = page.getByRole("dialog");
    await openDialog.getByRole("button", { name: "Abrir caja" }).click();
    await expect(openDialog).toBeHidden();

    await page.goto("/pos");
    await page.getByRole("button", { name: /Cuentas abiertas/ }).click();
    await page.getByRole("dialog").getByRole("link", { name: /#1/ }).click();
    await page.getByRole("button", { name: "Cobrar $25.00" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Cobrar $25.00" }).click();
    // A notice that leaves by itself; the screen is already waiting for the next account.
    const notice = page.getByText("Cuenta cobrada, $25.00");
    await expect(notice).toBeVisible();
    await expect(page.getByRole("button", { name: "Imprimir" })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.mouse.move(5, 500);
    await expect(notice).toBeHidden({ timeout: 12_000 });
  });

  // Once it has sold, the list has done its job.
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Ahora mismo" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Vamos a tu primera venta" })).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});
