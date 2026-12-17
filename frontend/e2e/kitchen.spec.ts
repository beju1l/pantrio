import { test, expect } from "@playwright/test";
test.skip(!process.env.TEST_URL, "Testserver nötig");
test("Eigener Vorrat, Barcode, Kochmodus und manuelle Einkäufe", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const click = (s: string) =>
    page
      .getByRole("button", { name: s, exact: true })
      .first()
      .click({ timeout: 4500 });
  const nav = (s: string) => page.locator("nav").getByText(s).click();
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await page.screenshot({ path: "test-results/signin.png" });
  await page.getByLabel("Vorname").fill("Carina");
  await page.getByLabel("E-Mail").fill(Date.now() + "@test.example");
  await page.getByLabel("Passwort").fill("demo-only-123");
  await page.getByRole("checkbox").uncheck();
  await click("Konto erstellen");
  await nav("Vorrat");
  await click("Artikel");
  await page.getByLabel("Bezeichnung").fill("Reis");
  await page.locator(".panel").getByLabel("Barcode").fill("12345678");
  await click("Speichern");
  await page.getByPlaceholder("Barcode eingeben").fill("12345678");
  await click("Suchen");
  await expect(page.getByLabel("Bezeichnung")).toHaveValue("Reis");
  await click("Speichern");
  await click("Vorhanden");
  await click("Knapp");
  await nav("Einkauf");
  await click("Reis Leer");
  await nav("Rezepte");
  await page.waitForTimeout(500);
  await page.screenshot({ path: "test-results/recipes.png" });
  await click("Eigenes");
  await page.getByLabel("Titel").fill("Reistest");
  await page.getByPlaceholder("Zutat", { exact: true }).fill("Reis");
  await page.getByLabel("Zubereitung").fill("Reis abspülen\nReis kochen");
  await click("Rezept speichern");
  await click("Kochmodus starten");
  await click("Weiter");
  await click("Fertig gekocht");
  await page.locator("article select").selectOption({ label: "Knapp" });
  await click("Abschließen");
  await nav("Vorrat");
  await expect(page.getByRole("button", { name: "Knapp" })).toBeVisible();
  await nav("Einkauf");
  await page.getByPlaceholder("Artikel hinzufügen").fill("Zahnseide");
  await click("Hinzufügen");
  await nav("Wochenplan");
  await click("Woche automatisch planen");
  await page
    .getByRole("button", { name: /Fixieren/ })
    .first()
    .click();
  const fixed = await page.locator(".day").first().innerText();
  await click("Woche automatisch planen");
  expect(await page.locator(".day").first().innerText()).toBe(fixed);
  await click("Einkaufsliste erstellen");
  await expect(
    page.getByRole("button", { name: "Zahnseide Manuell" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
