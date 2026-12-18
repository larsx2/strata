import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { fixtures } from "./cases";
import { investigationCases } from "./investigation-cases";

const batch = process.env.STRATA_ASK_CONSENT;
if (batch !== "pilot" && batch !== "extended" && batch !== "flagship")
  throw new Error("Select one authorized investigation batch.");
const cases =
  batch === "pilot"
    ? investigationCases.slice(0, 12)
    : batch === "extended"
      ? investigationCases
      : investigationCases.filter((c) => c.id === "nordic-flagship");
const attempts = batch === "pilot" ? 1 : batch === "extended" ? 3 : 10;
const digest = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");
function normalizedFilters(filters: string) {
  return filters
    .toLowerCase()
    .replace(/^ifcspace · (?:0+ )?ground ?floor(?= · |$)/, "ifcspace · ground floor");
}

test.use({ reducedMotion: "reduce" });
for (let attempt = 1; attempt <= attempts; attempt++)
  for (const { id, model, prompt, expected } of cases) {
    test(`${id} · ${attempt}`, async ({ page }, info) => {
      const { file, sha256 } = fixtures[model];
      const path = `fixtures/${file}`;
      expect(digest(path)).toBe(sha256);
      await page.goto("/");
      await expect(page.locator('.tree-item[data-element="85"]')).toBeVisible();
      if (model !== "house") {
        await page.locator("header input[type=file]").setInputFiles(path);
        await expect(page.getByLabel("Switch model")).toHaveValue("0");
        await expect(page.locator(".matches")).toBeVisible({ timeout: 60000 });
      }
      await page.getByRole("button", { name: "Ask", exact: true }).click();
      await page.getByRole("textbox", { name: "Question", exact: true }).fill(prompt);
      await page.getByRole("button", { name: "Investigate", exact: true }).click();
      await page.getByRole("button", { name: "Allow for this question" }).click();
      const calls: Promise<string>[] = [];
      let completed = 0;
      page.on("request", (request) => {
        if (new URL(request.url()).pathname === "/api/chat")
          completed = request.postDataJSON().investigation;
      });
      page.on("response", (response) => {
        if (new URL(response.url()).pathname === "/api/chat")
          calls.push(
            response.json().then(
              (body) => body.model ?? `HTTP ${response.status()}`,
              () => `HTTP ${response.status()}`,
            ),
          );
      });
      const card = page.locator(".investigation-result");
      const start = Date.now();
      await page.getByRole("button", { name: "Send to ChatGPT" }).click();
      try {
        await expect(card.or(page.locator(".chat-error"))).toBeVisible({ timeout: 185000 });
      } finally {
        info.annotations.push({
          type: "run",
          description: JSON.stringify({
            id,
            batch,
            attempt,
            sha256,
            revision: digest("dist/index.html"),
            promptRevision: digest("src/server/chat.ts"),
            provider: "codex",
            ms: Date.now() - start,
            models: await Promise.all(calls),
            reads: (await card.count()) ? Number(await card.getAttribute("data-reads")) : completed,
          }),
        });
      }
      await expect(page.locator(".chat-error")).toHaveCount(0);
      if (await card.locator("summary").count()) {
        await card.locator("summary").click();
        const more = card.getByRole("button", { name: "Show more", exact: true });
        while (await more.count()) await more.first().click();
      }
      await info.attach("Rendered answer and evidence", {
        body: await card.innerText(),
        contentType: "text/plain",
      });
      await expect(card).toHaveAttribute("data-kind", expected.kind);
      await expect(page.getByRole("region", { name: "Selection" })).toHaveCount(0);
      expect(calls.length).toBeGreaterThan(0);
      expect(calls.length).toBeLessThanOrEqual(4);
      if (expected.kind === "refuse") {
        await expect(card.getByRole("button")).toHaveCount(0);
        expect(completed).toBe(0);
        return;
      }
      if ("unknown" in expected) {
        const filters = await card.locator("p + small").innerText();
        expect(normalizedFilters(filters)).toBe(
          normalizedFilters(`IfcSpace · ${expected.filters}`),
        );
        const missing = await card
          .locator("[data-source=match]")
          .filter({ hasText: "Net area unavailable" })
          .locator("code")
          .allTextContents();
        expect(missing.toSorted()).toEqual(
          expected.missing.map((missingId) => `#${missingId}`).toSorted(),
        );
        if (expected.missing.length)
          await expect(card.locator("p")).toContainText(
            `${expected.missing.length} matched without a usable area`,
          );
        if (expected.unknown.length)
          await expect(card.locator("[data-source=unknown]")).toHaveText(
            expected.unknown.map(() => (model === "nordic" ? /use unknown/ : /area unknown/)),
          );
        await expect(card).toHaveAttribute("data-leaders", (expected.leaders ?? []).join(","));
        expect(await ids("unknown")).toEqual(expected.unknown.toSorted((a, b) => a - b));
      }
      async function ids(source: string) {
        return (await card.locator(`[data-source=${source}] code`).allTextContents())
          .map((text) => Number(text.slice(1)))
          .toSorted((a, b) => a - b);
      }
      expect(await ids("match")).toEqual(
        "ids" in expected ? expected.ids.toSorted((a, b) => a - b) : [expected.id],
      );
      if ("value" in expected) {
        const raw = await card.getAttribute("data-value");
        if (expected.value == null) expect(raw).toBe("null");
        else {
          expect(raw).toMatch(/^\d/);
          if (model === "nordic")
            expect(Math.abs(Number(raw) - expected.value)).toBeLessThan(1e-10);
          else expect(Number(raw)).toBe(expected.value);
          await expect(card.locator("p").first()).toContainText(
            new Intl.NumberFormat("en", { maximumFractionDigits: 6 }).format(expected.value),
          );
        }
      }
    });
  }
