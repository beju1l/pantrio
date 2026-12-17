import { test, expect } from "@playwright/test";
test.skip(!process.env.TEST_URL, "Testserver nötig");
test.use({
  viewport: { width: 375, height: 812 },
  hasTouch: true,
  isMobile: true,
});
test("Einkaufsmodus auf dem Handy", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Vorname").fill("Carina");
  await page.getByLabel("E-Mail").fill(Date.now() + "@test.example");
  await page.getByLabel("Passwort").fill("demo-only-123");
  await page.getByText("Konto erstellen").tap();
  await page.locator("nav").getByText("Wochenplan").tap();
  await page.getByText("Woche automatisch planen").tap();
  await page.waitForTimeout(600);
  await page.getByText("Einkaufsliste erstellen").tap();
  const lemon = page.locator(".buy").filter({ hasText: "Zitronensaft" });
  await expect(lemon).toHaveCount(1);
  await expect(lemon).not.toContainText("EL");
  await page.getByPlaceholder("Artikel hinzufügen").fill("Zimt");
  await page.getByRole("button", { name: "Hinzufügen", exact: true }).tap();
  await expect(
    page.locator(".buy").filter({ hasText: "Zimt" }),
  ).not.toContainText("Glas");
  await page.waitForTimeout(400);
  await page.screenshot({ path: "test-results/shop.png" });
  await page.getByLabel("Details für Zitronensaft").tap();
  await expect(page.locator("dialog")).toContainText("EL");
  await page.getByLabel("Notiz").fill("Bio");
  await page.getByText("Speichern", { exact: true }).tap();
  await expect(lemon).toContainText("Bio");
  await page.getByLabel("Listenansicht").tap();
  await lemon.tap();
  await expect(
    page.locator("s").filter({ hasText: "Zitronensaft" }),
  ).toHaveCount(1);
  await page.locator("s").filter({ hasText: "Zitronensaft" }).tap();
  await expect(lemon).toContainText("Bio");
  await page.getByLabel("Kachelansicht").tap();
  await lemon.scrollIntoViewIfNeeded();
  const box = await lemon.boundingBox();
  await page.mouse.move(box!.x + 15, box!.y + 50);
  await page.mouse.down();
  await page.waitForTimeout(650);
  await page.mouse.up();
  await expect(page.locator("dialog")).toBeVisible();
  await page.getByLabel("Schließen", { exact: true }).tap();
  await expect(lemon).toHaveCount(1);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Einkaufsliste" }),
  ).toBeVisible();
  for (const width of [320, 360, 390, 430]) {
    await page.setViewportSize({ width, height: 800 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  }
});
