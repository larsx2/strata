import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

test("switching during import replaces the pending model without waiting for it", async ({
  page,
}) => {
  const release = Promise.withResolvers<void>();
  await page.route("**/api/models", (route) =>
    route.fulfill({ json: ["fantasy_hotel_1/arc.ifc"] }),
  );
  await page.route("**/api/models/fantasy_hotel_1/arc.ifc", async (route) => {
    await release.promise;
    await route.fulfill({ status: 404 });
  });
  await page.goto("/");
  const picker = page.getByRole("combobox", { name: "Switch model" });
  const room = page.locator('.tree-item[data-element="85"]');
  await expect(room).toBeVisible();
  try {
    await picker.selectOption("fantasy_hotel_1/arc.ifc");
    const loading = page.getByRole("status");
    await expect(loading).toContainText("Fantasy Hotel 1 · Architecture");
    await expect(loading).toContainText("Reading IFC");
    await picker.selectOption("");
    await expect(room).toBeVisible();
    await expect(loading.filter({ hasText: "Fantasy Hotel" })).toHaveCount(0);
  } finally {
    release.resolve();
  }
});

test("the native picker stays below the header and scrolls to long recent files", async ({
  page,
}) => {
  await page.goto("/");
  const picker = page.getByRole("combobox", { name: "Switch model" });
  const sample = readFileSync("fixtures/models/Building-Architecture.ifc");
  for (let i = 1; i <= 4; i++) {
    await page.locator("header input[type=file]").setInputFiles({
      name: `${"WestRiverside".repeat(10)}-${i}.ifc`,
      mimeType: "application/octet-stream",
      buffer: sample,
    });
    await expect(picker.locator('optgroup[label="Recent files"] option')).toHaveCount(i);
  }
  for (const width of [626, 320]) {
    await page.setViewportSize({ width, height: 320 });
    await picker.click();
    await page.keyboard.press("End");
    const last = picker.getByRole("option").last();
    await expect(last).toBeInViewport({ ratio: 1 });
    const box = (await last.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y).toBeGreaterThanOrEqual((await page.locator("header").boundingBox())!.height);
    await page.keyboard.press("Escape");
    await expect(picker).toHaveValue("0");
  }
  await picker.click();
  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");
  await expect(picker).toHaveValue("");
  await expect(page.locator(".filename")).toHaveText("Building-Architecture.ifc");
});
