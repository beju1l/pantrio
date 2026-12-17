import { test, expect } from "@playwright/test";
test.skip(!process.env.TEST_URL, "Nur gegen separaten Testserver");
test("gemeinsamer Haushalt, Plan, Freigabe und Offline-Einkauf", async ({
  page,
  browser,
  baseURL,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true }).first();
  const id = Date.now();
  await page.goto("/");
  await page.getByLabel("Vorname").fill("Benny");
  await page.getByLabel("E-Mail").fill("test" + id + "@example.test");
  await page.getByLabel("Passwort").fill("test-only-123");
  await button("Konto erstellen").click();
  await expect(page.locator(".hero")).toContainText("Cremige");
  await page.waitForTimeout(500);
  await page.screenshot({ path: "test-results/home.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/mobile.png" });
  await button("Haushalt").click();
  await button("Mitglied einladen").click();
  const url = await page.locator(".overlay input").inputValue();
  await button("Schließen").click();
  const other = await browser.newPage({
    baseURL,
    viewport: { width: 375, height: 812 },
  });
  await other.goto(url);
  await other.getByLabel("Vorname").fill("Carina");
  await other.getByLabel("E-Mail").fill("second" + id + "@example.test");
  await other.getByLabel("Passwort").fill("test-only-123");
  await other.getByText("Haushalt beitreten").click();
  await expect(other.locator(".hero")).toContainText("Cremige");
  await button("Jetzt kochen").click();
  page.once("dialog", (d) => d.accept());
  await button("Rezept für Bring! freigeben").click();
  const share = await page
    .getByText("Zu Bring! hinzufügen")
    .getAttribute("href", { timeout: 5000 });
  const recipe = await (await page.request.get(share!)).text();
  expect(recipe).toContain("recipeIngredient");
  expect(recipe).not.toContain("Benny");
  await button("Freigabe widerrufen").click();
  await expect(page.getByText("Freigabe widerrufen")).toHaveCount(0);
  expect((await page.request.get(share!)).ok()).toBe(false);
  await button("Wochenplan").click();
  await button("Woche automatisch planen").click();
  await expect(page.locator(".day")).toHaveCount(7);
  await page.screenshot({ path: "test-results/plan.png" });
  await button("Einkaufsliste erstellen").click();
  await expect(
    page.getByRole("button", { name: "Toilettenpapier Leer" }),
  ).toBeVisible();
  await page.getByPlaceholder("Artikel hinzufügen").fill("Seife");
  await button("Hinzufügen").click();
  await other.locator("nav").getByText("Einkauf").click();
  await expect(
    other.getByRole("button", { name: "Seife Manuell" }),
  ).toBeVisible({ timeout: 8000 });
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.context().setOffline(true);
  await page.getByRole("button", { name: "Seife Manuell" }).click();
  await expect(
    page
      .locator("s")
      .getByText("Seife")
      .or(page.locator("s").filter({ hasText: "Seife" })),
  ).toBeVisible();
  await page.reload();
  await page.locator("nav").getByText("Einkauf").click();
  await expect(page.locator("s").filter({ hasText: "Seife" })).toBeVisible();
  await page.context().setOffline(false);
  await expect(other.locator("s").filter({ hasText: "Seife" })).toBeVisible({
    timeout: 12000,
  });
  for (const label of ["Heute", "Vorrat", "Rezepte", "Wochenplan", "Einkauf"]) {
    await page.locator("nav").getByText(label).click();
    await page.waitForTimeout(250);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      label,
    ).toBe(390);
  }
  await page.locator("nav").getByText("Vorrat").click();
  await other.locator("nav").getByText("Vorrat").click();
  const milk = (p: any) =>
    p
      .locator(".line")
      .filter({ hasText: "Milch" })
      .getByRole("button", { name: "Knapp" });
  await page.context().setOffline(true);
  await milk(page).click();
  await milk(other).click();
  await other
    .locator(".line")
    .filter({ hasText: "Milch" })
    .getByRole("button", { name: "Leer" })
    .click();
  await expect(other.getByText("Synchronisiere", { exact: false })).toHaveCount(
    0,
  );
  await page.context().setOffline(false);
  await expect(page.getByText("Gleichzeitig geändert")).toBeVisible({
    timeout: 9000,
  });
  await button("Aktuellen Stand übernehmen").click();
  await expect(
    page
      .locator(".line")
      .filter({ hasText: "Milch" })
      .getByRole("button", { name: "Vorhanden" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
  await other.close();
});
test("Haushalte, Konflikte und idempotente Updates", async ({
  playwright,
  baseURL,
}) => {
  const a = await playwright.request.newContext({ baseURL }),
    b = await playwright.request.newContext({ baseURL });
  for (const [i, c] of [a, b].entries())
    await c.post("/api/v1/auth/register", {
      data: {
        name: "Test",
        email: Date.now() + i + "@example.test",
        password: "test-only-123",
      },
    });
  const hid = (await (await a.get("/api/v1/household")).json()).hid;
  const data = {
    hid,
    op: crypto.randomUUID(),
    changes: [
      { kind: "inventory", key: "milch", value: { name: "Milch" }, v: 0 },
    ],
  };
  for (const c of [a, a, b])
    expect((await c.post("/api/v1/inventory", { data })).status()).toBe(
      c === a ? 200 : 403,
    );
  data.op = crypto.randomUUID();
  expect((await a.post("/api/v1/inventory", { data })).status()).toBe(409);
  expect((await (await b.get("/api/v1/household")).json()).rows).toHaveLength(
    0,
  );
  await a.dispose();
  await b.dispose();
});
