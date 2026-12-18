import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import office from "../fixtures/office/expected.json" with { type: "json" };
import { fixtures } from "./cases";
import { ask } from "./ask";

test.use({ reducedMotion: "reduce" });

async function open(page: Page, name: "nordic" | "hospital" | "mechanical" | "residential") {
  if (process.env.STRATA_ASK_CONSENT !== "complex")
    throw new Error("Complex Ask evaluation requires separate consent.");
  const { file, sha256 } = fixtures[name];
  const path = `fixtures/${file}`;
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  expect(hash.digest("hex")).toBe(sha256);
  await page.goto("/");
  await expect(page.locator('.tree-item[data-element="85"]')).toBeVisible();
  await page.locator("header input[type=file]").setInputFiles(path);
  await expect(page.getByLabel("Switch model")).toHaveValue("0");
  await expect(page.locator(".matches")).toBeVisible({ timeout: 60000 });
}

const chat = (page: Page) => page.getByRole("button", { name: "Ask", exact: true }).click();
const results = (page: Page) => page.getByRole("button", { name: "View results" }).click();

test("Nordic office: strict meeting-room area query returns the exact occurrences", async ({
  page,
}) => {
  await open(page, "nordic");
  await chat(page);
  const turn = await ask(
    page,
    "Show meeting rooms larger than 20 m² across all storeys. Use recorded room use, not name matching.",
  );
  expect(turn.reply.intent).toMatchObject({
    action: "list",
    criteria: { use: "Meeting", minArea: 20 },
  });
  const total = office.totalArea.toLocaleString("en", { maximumFractionDigits: 6 });
  await expect(page.locator(".answer-model")).toContainText(`${total} m²`);
  await results(page);
  const rows = page.locator(".matches [data-match=true] code");
  await expect(rows).toHaveCount(office.matches.length);
  expect((await rows.allTextContents()).toSorted()).toEqual(
    office.matches.map(({ id }) => `#${id}`).toSorted(),
  );
});

// Counts and occurrence identifiers from the pinned STEP records, not the viewer.
for (const [model, kind, type, count] of [
  ["hospital", "doors", "IfcDoor", 440],
  ["mechanical", "duct segments", "IfcDuctSegment", 4816],
] as const) {
  test(`West Riverside ${model}: count and show ${kind}`, async ({ page }) => {
    await open(page, model);
    await chat(page);
    const first = await ask(
      page,
      `How many ${kind} are in the entire model? Give the count in digits and show all matching objects.`,
    );
    expect(first.reply.intent).toMatchObject({ action: "list", criteria: { ifcClass: type } });
    expect(first.reply.answer.replace(/(\d)[,\s](?=\d{3}\b)/g, "$1")).toMatch(
      new RegExp(`\\b${count}\\b`),
    );
    await results(page);
    await expect(page.locator(".result-head h2")).toHaveText(
      new RegExp(`^${count.toLocaleString("en")} `),
    );
    if (model === "mechanical") {
      await chat(page);
      const next = await ask(
        page,
        "Inspect #3261 from that system and give its recorded name exactly.",
      );
      expect(next.request.history.map((turn) => turn.question)).toEqual([first.request.prompt]);
      expect(next.reply.answer).toContain("Round Duct:Taps:758860");
      await expect(page.getByRole("region", { name: "Selection" })).toContainText(
        "38mgLsUHP0CBIlmkuIlPoQ",
      );
    }
  });
}

test("Fantasy Residential: recognize an isolated spiral flight and inspect its parent", async ({
  page,
}) => {
  await open(page, "residential");
  await page.getByRole("searchbox", { name: "Search model" }).fill("#177632");
  await page.locator('.tree-item[data-element="177632"]').click();
  const selection = page.getByRole("region", { name: "Selection" });
  await selection.getByRole("button", { name: "Isolate", exact: true }).click();
  await expect(page.getByRole("button", { name: "Exit isolation", exact: true })).toBeVisible();
  await chat(page);
  await page.getByRole("button", { name: "Capture view" }).click();
  await expect(page.getByRole("button", { name: "Preview image" })).toBeVisible();
  const first = await ask(
    page,
    "What shape does the stair flight trace in the attached view? Describe the visible geometry and cite its STEP ID.",
  );
  expect(first.request.image).toBeDefined();
  expect(first.reply.answer).toMatch(/\b(spiral|helic(?:al|oid)|helix|corkscrew)\b/i);
  expect(first.reply.answer).toMatch(/#177632\b/);
  const second = await ask(
    page,
    "Inspect the parent stair of that flight, not the flight itself. Use its STEP ID.",
  );
  expect(second.request.image).toBeUndefined();
  expect(second.request.history.map((turn) => turn.question)).toEqual([first.request.prompt]);
  expect(second.reply.intent).toMatchObject({ action: "inspect", id: 177210 });
  await expect(selection).toContainText("0VDtd6CSH14BkmxY3n1Lme");
});
