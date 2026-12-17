import { expect, test } from "@playwright/test";

test("floor plans share identity and visibility without narrowing the room query", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator("header input[type=file]").setInputFiles("fixtures/controlled/office.ifc");
  await expect(page.locator(".filename")).toHaveText("office.ifc");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("Interior").click();
  const upper = page.locator('.tree-item[data-element="103"]');
  await upper.click();
  await button("2D").click();
  const storey = page.getByLabel("Plan storey");
  const plan = page.locator('canvas[aria-label^="Floor plan"]');
  const selected = page.getByRole("region", { name: "Selection" });
  await expect(storey).toHaveValue("40");
  await expect(plan).toBeVisible();
  await expect(selected).toContainText("21 m²");
  await button("Isolate").click();
  await expect(page.getByText("Only Cedar")).toBeVisible();
  await button("3D").click();
  await expect(selected).toContainText("#103");
  await button("Exit isolation").first().click();
  await button("2D").click();
  await storey.selectOption("30");
  await expect(upper).toBeVisible();
  const height = page.getByRole("spinbutton", { name: "Cut height in metres" });
  await height.fill("12");
  await height.press("Enter");
  await expect(page.getByText("No geometry at this cut")).toBeVisible();
  await height.fill("1.2");
  await height.press("Enter");
  await expect(plan).toBeVisible();
  await expect(page.getByText("No geometry at this cut")).toHaveCount(0);
  // Both Cedars occupy the same place in plan. The ground-floor pick must not reuse #103.
  const box = (await plan.boundingBox())!;
  await plan.click({ position: { x: box.width * 0.3, y: box.height * 0.5 } });
  await expect(selected).toContainText("#101");
  await expect(selected).toContainText("19 m²");
  await upper.click();
  await expect(storey).toHaveValue("40");
  await expect(selected).toContainText("#103");
  await button("Fit model").click();
  const fitted = await plan.screenshot();
  await button("Zoom in").click();
  await expect.poll(async () => (await plan.screenshot()).equals(fitted)).toBe(false);
  await button("Fit model").click();
  await expect.poll(async () => (await plan.screenshot()).equals(fitted)).toBe(true);
  await button("Ask").click();
  await button("Capture view").click();
  await expect(button("Preview image")).toBeVisible();
  await page.getByRole("combobox", { name: "Switch model" }).selectOption("");
  await expect(page.locator(".filename")).toHaveText("Building-Architecture.ifc");
  await expect(button("3D")).toHaveAttribute("aria-pressed", "true");
  await expect(plan).toHaveCount(0);
});
