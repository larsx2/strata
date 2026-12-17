import { test, expect } from "@playwright/test";
import { ask } from "./ask";

// Separate Playwright project. Only the bundled sample and its tree row may leave the browser.
test("Ask reads a screenshot, selects the right occurrence and grounds a follow-up", async ({
  page,
}) => {
  test.setTimeout(210000);
  if (process.env.STRATA_ASK_CONSENT !== "1")
    throw new Error("Live Ask requires STRATA_ASK_CONSENT=1.");
  await page.goto("/");
  await page.getByRole("button", { name: "All objects (20)", exact: true }).click();
  const row = page.locator('.tree-item[data-element="116"]');
  await expect(row).toContainText("kitchen");
  const image = await row.screenshot();
  await page.getByRole("button", { name: "Interior" }).click();
  await page.getByRole("button", { name: "Rooms 2", exact: true }).click();
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await page
    .locator(".composer input[type=file]")
    .setInputFiles({ name: "row.png", mimeType: "image/png", buffer: image });
  await expect(page.getByRole("button", { name: "Preview image" })).toBeVisible();
  const first = await ask(
    page,
    "Inspect the exact STEP ID in the attached screenshot. Which object is it? Cite its ID.",
  );
  expect(first.request.image).toBeDefined();
  expect(first.request.history).toEqual([]);
  expect(first.reply.answer).toMatch(/#116\b/);
  expect(first.reply.intent?.action).toBe("inspect");
  await expect(page.getByRole("region", { name: "Selection" })).toContainText("#116");
  const second = await ask(page, "Which material is recorded for it? Use the exact material name.");
  expect(second.request.image).toBeUndefined();
  expect(second.request.history.map((turn) => turn.question)).toEqual([first.request.prompt]);
  expect(second.reply.answer).toContain("wood_mdf_plate");
});
