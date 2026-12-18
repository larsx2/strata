import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { localIntent } from "../src/assistant/intent";
import type { ChatRequest } from "../src/assistant/chat";

// Never spend subscription usage in Playwright. Exercise real local queries and rendering
// with deterministic interpretations at the provider boundary.
test.beforeEach(async ({ page }) => {
  await page.route("**/api/chat", async (route) => {
    const { prompt } = route.request().postDataJSON() as ChatRequest;
    const intent = localIntent(prompt);
    await route.fulfill({
      json: intent
        ? { answer: "Here’s what I found.", intent }
        : { answer: "This model is read-only." },
    });
  });
});
const fixture = "fixtures/controlled/office.ifc";
const house = "fixtures/models/Building-Architecture.ifc";
async function open(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("button", { name: /living room/i })).toBeVisible();
}
async function ask(page: Page, text: string) {
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await page.getByRole("textbox", { name: "Question", exact: true }).fill(text);
  await page.getByRole("button", { name: "Send to ChatGPT" }).click();
  await expect(page.getByRole("log")).toContainText(text);
  await expect(page.getByRole("textbox", { name: "Question", exact: true })).toBeEditable();
}
async function load(page: Page, file: string) {
  await page.locator("header input[type=file]").setInputFiles(file);
  await expect(page.getByRole("button", { name: "Find", exact: true })).toBeVisible({
    timeout: file === real ? 25000 : 5000,
  });
}
const selected = (page: Page) => page.getByRole("region", { name: "Selection" });

async function elementAction(page: Page, name: string) {
  await selected(page).getByRole("heading").first().click({ button: "right" });
  await page.getByRole("dialog").getByRole("button", { name, exact: true }).click();
}

test("both inputs highlight both house spaces and a new empty result clears them", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("button", { name: "Interior" }).click();
  const { x } = (await page.locator("canvas").boundingBox())!;
  const rooms = () =>
    Promise.all(
      [
        { x: x + 535, y: 400 },
        { x: x + 367, y: 565 },
      ].map((point) => page.screenshot({ clip: { ...point, width: 12, height: 12 } })),
    );
  const original = await rooms();
  await ask(page, "Show me the spaces on the ground floor.");
  const matched = await rooms();
  for (const [index, pixels] of matched.entries())
    expect(pixels.equals(original[index]!)).toBe(false);
  await ask(page, "Show windows");
  expect(await rooms()).toEqual(original);
  await page.getByRole("button", { name: "View results" }).last().click();
  await page.getByText("Filters", { exact: true }).click();
  await page.locator('select[name="ifcClass"]').selectOption("IfcSpace");
  await page.locator('select[name="storey"]').selectOption("#45");
  await page.getByRole("button", { name: "Apply filters" }).click();
  expect(await rooms()).toEqual(matched);
});

test("tree, ray and report link to the same house identities; absent floor and no edit", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("button", { name: "All objects (20)" }).click();
  await page.getByRole("button", { name: /living room/i }).click();
  await expect(selected(page)).toContainText("#85");
  await expect(selected(page)).toContainText("kitchen");
  await page.getByRole("button", { name: /entry hall/i }).click();
  await expect(selected(page)).toContainText("#135");
  await ask(page, "Show me the spaces on the ground floor.");
  await expect(page.getByRole("log")).toContainText("living room");
  await page.getByRole("button", { name: "View results" }).click();
  await expect(page.locator(".results [data-match=true]")).toHaveCount(2);
  await expect(page.locator(".results")).toContainText("00 groundfloor");
  await ask(page, "Focus on the living room.");
  await expect(selected(page)).toContainText("#85");
  await page.getByRole("button", { name: "Find", exact: true }).click();
  await expect(page.getByRole("button", { name: /living room/i, pressed: true })).toBeInViewport({
    ratio: 0.95,
  });
  await ask(page, "Change a finish to wood");
  await expect(page.getByRole("log")).toContainText("read-only");
  await expect(selected(page)).toContainText("#85");
  await ask(page, "List spaces on the third storey");
  await page.getByRole("button", { name: "View results" }).last().click();
  await expect(page.locator(".results")).toContainText("not found");
});

test("controlled areas, duplicates, reveal, separation, inspection without a mesh and reset", async ({
  page,
}) => {
  await open(page);
  await load(page, fixture);
  await page.getByRole("button", { name: "Interior" }).click();
  const results = page.locator(".results");
  await expect(results).toContainText("60 m²");
  await expect(results).toContainText("1 missing");
  await ask(page, "Focus on Cedar");
  await expect(page.getByRole("log")).toContainText("Which occurrence");
  await expect(selected(page)).toHaveCount(0);
  await page.locator(".notice").getByRole("button", { name: /#103/ }).click();
  await expect(selected(page)).toContainText("21 m²");
  await ask(page, "Show meeting rooms over 20 m²");
  await page.getByRole("button", { name: "View results" }).click();
  await expect(results.locator(".matches [data-match=true]")).toHaveCount(1);
  await expect(results.locator(".matches [data-match=true]")).toContainText("#103");
  await expect(results).toContainText("1 unassessed");
  await elementAction(page, "Hide");
  await expect(results.locator(".matches [data-match=true]")).toHaveCount(1);
  await results.locator(".matches [data-match=true]").click();
  await expect(selected(page)).not.toContainText("Hidden");
  await ask(page, "Isolate this storey");
  await ask(page, "Separate floors");
  await expect(page.getByRole("log")).toContainText("Isolation is still active");
  await expect(page.getByRole("button", { name: "Separate floors" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await ask(page, "Reset the view");
  await expect(selected(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Separate floors" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(page.locator(".history")).toContainText("Isolate this storey");
  await page.getByRole("button", { name: "Find", exact: true }).click();
  await expect(results.locator(".matches [data-match=true]")).toHaveCount(1);
  await page.getByRole("button", { name: /^All objects \(/ }).click();
  await page.getByRole("button", { name: /Desk/ }).click();
  await expect(selected(page)).toContainText("No drawable geometry");
  await expect(page.getByLabel("Selected world bounds")).toHaveCount(0);
  await expect(page.getByText("Unassigned", { exact: false }).first()).toBeVisible();
  await ask(page, "Highlight all windows");
  await expect(page.getByRole("log")).toContainText("Highlighted 2");
});

test("only consented context leaves; cancellation, offline failure and replacement reject late actions", async ({
  page,
}) => {
  const payloads: ChatRequest[] = [];
  const releases: Array<() => void> = [];
  await page.route("**/api/chat", async (route) => {
    payloads.push(route.request().postDataJSON());
    if (payloads.length === 2) return route.fulfill({ status: 503 });
    const gate = Promise.withResolvers<void>();
    releases.push(gate.resolve);
    await gate.promise;
    await route.fulfill({
      json: { answer: "Here", intent: { action: "focus", id: 101 } },
    });
  });
  await open(page);
  await page.getByRole("button", { name: /living room/i }).click();
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  const input = page.getByRole("textbox", { name: "Question", exact: true });
  await input.fill("Hide this");
  await page.getByRole("button", { name: "What ChatGPT receives" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Your message", { exact: true })).toBeVisible();
  await expect(dialog.locator("pre")).toBeHidden();
  await dialog.getByText("Exact model text").click();
  await expect(dialog.locator("pre")).toBeVisible();
  await expect(dialog).toContainText("OpenAI");
  await expect(dialog).toContainText("living room");
  await dialog.getByRole("button", { name: "Close" }).click();
  expect(payloads).toEqual([]);
  await input.press("Enter");
  await expect(dialog).toBeHidden();
  await expect.poll(() => releases.length).toBe(1);
  expect(payloads[0]?.context).toContain('"id":85');
  expect(payloads[0]?.context).toContain("World bounds in metres");
  expect(payloads[0]?.context).not.toContain("Building-Architecture.ifc");
  expect(payloads[0]?.history).toEqual([]);
  expect(payloads[0]?.image).toBeUndefined();
  await expect(page.locator(".composer").getByRole("status")).toHaveText("Thinking…");
  await expect(input).toBeHidden();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue(payloads[0]!.prompt);
  releases.shift()!();
  await expect(selected(page)).toContainText("#85");
  await input.fill("Isolate this storey");
  await input.press("Enter");
  await expect(page.getByRole("alert")).toContainText("unavailable");
  await input.fill("Select the first");
  await input.press("Enter");
  await expect.poll(() => releases.length).toBe(1);
  await load(page, fixture);
  await page.getByRole("button", { name: "Interior" }).click();
  releases.shift()!();
  await expect(page.locator(".results [data-match=true]")).toHaveCount(4);
  await expect(selected(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByRole("log")).not.toContainText("Hide this");
  await input.fill("What is this?");
  await page.getByRole("button", { name: "What ChatGPT receives" }).click();
  await expect(dialog).not.toContainText("living room");
  await expect(dialog.locator("pre")).toBeHidden();
  await expect(dialog.locator("dd").filter({ hasText: "Cedar" })).toBeVisible();
  expect(payloads).toHaveLength(3);
});

test("Ask measures named objects outside the last query before sending", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Walls 4" }).click();
  const wallRequest = page.waitForRequest("**/api/chat");
  await ask(page, "what are the size of the walls?");
  const walls: ChatRequest = (await wallRequest).postDataJSON();
  for (const id of [158, 182, 201, 228])
    expect(walls.context).toContain(`World bounds in metres for #${id} `);
  const kitchenRequest = page.waitForRequest("**/api/chat");
  await ask(page, "give me more info on the kitchen");
  const kitchen: ChatRequest = (await kitchenRequest).postDataJSON();
  expect(kitchen.context).toContain('"type":"IfcFurniture","name":"kitchen"');
  expect(kitchen.context).toContain('"parent":{"id":85');
  expect(kitchen.context).toContain("wood_mdf_plate");
  expect(kitchen.context).toMatch(/World bounds in metres for #116 .*X 0\.600, Y 0\.900, Z 1\.600/);
});

test("Ask sends the reviewed screenshot once and grounds follow-ups in this thread", async ({
  page,
}) => {
  const requests: ChatRequest[] = [];
  await page.route("**/api/chat", async (route) => {
    const request: ChatRequest = route.request().postDataJSON();
    requests.push(request);
    await route.fulfill({
      json:
        requests.length === 1
          ? {
              answer: "The model contains two spaces.",
              intent: { action: "list", criteria: { ifcClass: "IfcSpace" } },
            }
          : { answer: "That is the selected living room." },
    });
  });
  await open(page);
  await page.getByRole("button", { name: "Interior" }).click();
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  const input = page.getByRole("textbox", { name: "Question", exact: true });
  await page.getByRole("button", { name: "Capture view" }).click();
  await page.getByRole("button", { name: "Preview image" }).click();
  await expect(page.getByRole("dialog", { name: "Image preview" })).toBeVisible();
  await page.keyboard.press("Escape");
  await input.fill("What is this?");
  await input.press("Shift+Enter");
  await expect(input).toHaveValue("What is this?\n");
  await input.press("Enter");
  await expect(page.getByRole("dialog")).toBeHidden();
  const log = page.getByRole("log");
  await expect(log).toContainText("two spaces");
  expect(requests[0]?.image).toMatch(/^data:image\/jpeg;base64,\/9j/);
  expect(requests[0]?.context).toContain("living room");
  await log.getByRole("button", { name: /living room/i }).click();
  await expect(selected(page)).toContainText("#85");
  await ask(page, "And what about this one?");
  expect(requests[1]?.image).toBeUndefined();
  expect(requests[1]?.history[0]?.question).toBe("What is this?");
  expect(requests[1]?.history[0]?.answer).toContain("two spaces");
  expect(requests[1]?.context).toContain("kitchen");
  await page.getByRole("button", { name: "New chat", exact: true }).click();
  await expect(log).not.toContainText("two spaces");
  await page.getByRole("button", { name: "Conversation history" }).click();
  await page
    .locator(".thread-list")
    .getByRole("button", { name: "What is this?", exact: true })
    .click();
  await expect(log).toContainText("two spaces");
  await page.setViewportSize({ width: 390, height: 780 });
  await expect(input).toBeInViewport();
  await expect(page.getByRole("button", { name: "Send to ChatGPT" })).toBeInViewport();
});

test("paste, drop and choose screenshots without uploading on attach", async ({ page }) => {
  await open(page);
  let sent = 0;
  page.on("request", (req) => {
    if (req.url().endsWith("/api/chat")) sent++;
  });
  await page.keyboard.press("2");
  const input = page.getByRole("textbox", { name: "Question", exact: true });
  const picker = page.locator('input[aria-label="Choose image"]');
  await picker.setInputFiles({
    name: "not.png",
    mimeType: "image/png",
    buffer: Buffer.from("invalid"),
  });
  await expect(page.getByRole("alert")).toContainText("PNG");
  const png = await page.locator("canvas").screenshot();
  await picker.setInputFiles({
    name: "model.png",
    mimeType: "image/png",
    buffer: png,
  });
  const remove = page.getByRole("button", { name: "Remove image" });
  await remove.click();
  for (const type of ["drop", "paste"] as const) {
    await input.evaluate(
      (element, { type: event, base64 }) => {
        const files = new DataTransfer();
        files.items.add(
          new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], "image.png", {
            type: "image/png",
          }),
        );
        element.dispatchEvent(
          event === "paste"
            ? new ClipboardEvent(event, { bubbles: true, clipboardData: files })
            : new DragEvent(event, { bubbles: true, dataTransfer: files }),
        );
      },
      { type, base64: png.toString("base64") },
    );
    await remove.click();
  }
  expect(sent).toBe(0);
});

test("Find follows the building view without losing the previous category", async ({ page }) => {
  await open(page);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const roof = button("Roofs 1");
  const rooms = button("Rooms 2");
  await button("Interior").click();
  await expect(roof).toBeDisabled();
  await expect(button("Slabs 3")).toBeEnabled();
  await button("Exterior").click();
  await expect(rooms).toBeDisabled();
  await expect(button("All objects (20)")).toHaveAttribute("aria-pressed", "true");
  await roof.click();
  await expect(page.locator(".matches [data-match=true]")).toContainText("#252");
  await button("Interior").click();
  await expect(roof).toBeDisabled();
  await expect(button("All objects (20)")).toHaveAttribute("aria-pressed", "true");
  await page.locator(".filters summary").click();
  await expect(page.getByRole("option", { name: "IfcRoof", exact: true })).toBeEnabled();
  await button("Exterior").click();
  await expect(roof).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('select[name="ifcClass"]')).toHaveValue("IfcRoof");
  await button("Explode components").click();
  await expect(rooms).toBeEnabled();
  await expect(roof).toBeEnabled();
});

test("an explicit class filter includes objects outside the building view", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Interior" }).click();
  const roof = page.getByRole("button", { name: "Roofs 1" });
  await expect(roof).toBeDisabled();
  await page.locator(".filters summary").click();
  const type = page.locator('select[name="ifcClass"]');
  await type.selectOption("IfcRoof");
  await page.getByRole("button", { name: "Apply filters" }).click();
  const matches = page.locator(".matches [data-match=true] code");
  await expect(matches).toHaveText(["#252"]);
  await page.getByRole("button", { name: "Reset view" }).click();
  await expect(roof).toBeEnabled();
  await expect(matches).toHaveText(["#252"]);
  await page.locator(".filters summary").click();
  await expect(type).toHaveValue("IfcRoof");
});

test("Ask and View results keep the house room IDs and context in Exterior", async ({ page }) => {
  await open(page);
  const exterior = page.getByRole("button", { name: "Exterior" });
  await exterior.click();
  await ask(page, "Show rooms");
  const log = page.getByRole("log");
  await expect(log.locator(".answer-model code")).toHaveText(["#85", "#135"]);
  const request = page.waitForRequest("**/api/chat");
  await ask(page, "Show walls");
  const { context }: ChatRequest = (await request).postDataJSON();
  await log.getByRole("button", { name: "View results" }).first().click();
  await expect(exterior).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Rooms 2" })).toBeDisabled();
  await expect(page.locator(".matches [data-match=true] code")).toHaveText(["#85", "#135"]);
  const facts = context.split("\n");
  const summary = facts.find((line) => line.startsWith("Current results: "))!;
  expect(JSON.parse(summary.slice("Current results: ".length))).toMatchObject({
    criteria: { ifcClass: "IfcSpace" },
    count: 2,
  });
  const samples = facts.filter((line) => line.startsWith("Result sample: "));
  expect(samples.map((line) => JSON.parse(line.slice("Result sample: ".length)).id)).toEqual([
    85, 135,
  ]);
});

test("the toolbar and palette explain why the house cannot separate floors", async ({ page }) => {
  await open(page);
  const floors = page.getByRole("button", { name: "Separate floors" });
  await expect(floors).toBeVisible();
  await expect(floors).toBeDisabled();
  await expect(floors).toHaveAccessibleDescription(/two storeys at different elevations/);
  await page.keyboard.press("Control+k");
  const search = page.getByRole("combobox", { name: "Search commands" });
  await search.fill("Separate floors");
  const option = page.getByRole("option", {
    name: "Separate floors",
    exact: true,
  });
  await expect(option).toBeDisabled();
  await expect(option).toContainText("two storeys at different elevations");
  await expect(option).toHaveAccessibleDescription(/two storeys at different elevations/);
  await search.press("Enter");
  await expect(search).toBeFocused();
});

test("palette, shortcut help and collapsible rail leave typing alone", async ({ page }) => {
  await open(page);
  const press = (key: string) => page.keyboard.press(key);
  await press("?");
  await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toContainText(
    "Explode components",
  );
  await press("Escape");
  for (const combo of ["Meta+k", "Control+k"]) {
    await press(combo);
    await page.getByRole("combobox", { name: "Search commands" }).fill("Color by class");
    await press("Enter");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  await press("]");
  await expect(page.getByRole("complementary")).toHaveCount(0);
  await press("2");
  const input = page.getByRole("textbox", { name: "Question", exact: true });
  await input.pressSequentially("xrf?e123");
  await expect(input).toHaveValue("xrf?e123");
  await expect(page.getByRole("button", { name: "Explode components" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Find", exact: true }).click();
  await page.getByRole("button", { name: "All objects (20)" }).click();
  const kitchen = page.getByRole("button", { name: /kitchen.*#116/i });
  await expect(kitchen).toBeVisible();
  await page.getByRole("button", { name: "Collapse branch 85" }).click();
  await expect(kitchen).toHaveCount(0);
  const search = page.getByRole("searchbox", { name: "Search model" });
  await search.fill("ifcfurniture");
  await expect(kitchen).toBeVisible();
  await search.fill(" KITCHEN ");
  await expect(kitchen).toBeVisible();
  await search.fill("#116");
  await expect(page.getByRole("button", { name: /living room/i })).toBeVisible();
  await kitchen.click();
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(kitchen).toHaveAttribute("aria-pressed", "true");
  await kitchen.focus();
  await page.keyboard.press("e");
  await expect(page.getByRole("button", { name: "Explode components" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await press("r");
  await expect(page.getByRole("button", { name: "Explode components" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
});

test("a named question selects its element and verified references can be revisited", async ({
  page,
}) => {
  await page.route("**/api/chat", (route) =>
    route.fulfill({
      json: {
        answer:
          "The **kitchen** is furniture, not a room.\n- Inside the living room #85\n- No area recorded\n\nUnverified #999999 <img src=x>",
        intent: { action: "inspect", criteria: { name: "kitchen" } },
      },
    }),
  );
  await open(page);
  await ask(page, "What do you know about the kitchen?");
  const log = page.getByRole("log");
  await expect(selected(page)).toContainText("#116");
  await expect(log.locator("strong")).toHaveText("kitchen");
  await expect(log.getByRole("listitem")).toHaveCount(2);
  await expect(log.locator("img")).toHaveCount(0);
  await expect(log.getByRole("button", { name: /999999/ })).toHaveCount(0);
  await log.getByRole("button", { name: /#85/ }).click();
  await expect(selected(page)).toContainText("#85");
  await log.getByRole("button", { name: /#116/ }).click();
  await expect(selected(page)).toContainText("#116");
});

test("Find searches across types; the separate inspector preserves the draft and original bounds", async ({
  page,
}) => {
  await open(page);
  const search = page.getByRole("searchbox", { name: "Search model" });
  await search.fill("kitchen");
  await search.press("Enter");
  await expect(page.locator(".matches [data-match=true]")).toHaveCount(1);
  await page.locator(".matches [data-match=true]").click();
  const inspector = selected(page);
  await expect(inspector).toContainText("IfcFurniture");
  await expect(inspector.getByRole("img")).toBeVisible();
  const bounds = await inspector.locator("figcaption").innerText();
  const dimensions = page
    .getByRole("region", { name: "Model view" })
    .getByLabel("Selected world bounds");
  const kitchen = ["W 0.6 m", "H 0.9 m", "L 1.6 m"];
  await expect(dimensions.locator("text")).toHaveText(kitchen);
  for (const line of await dimensions.locator("path").all()) await expect(line).toBeInViewport();
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  const question = page.getByRole("textbox", { name: "Question", exact: true });
  await question.fill("What is this?");
  await page.getByRole("button", { name: "Explode components" }).click();
  expect(await inspector.locator("figcaption").innerText()).toBe(bounds);
  await expect(dimensions.locator("text")).toHaveText(kitchen);
  const canvas = (await page.locator("canvas").boundingBox())!;
  expect((await inspector.boundingBox())!.x).toBeGreaterThanOrEqual(canvas.x + canvas.width);
  await inspector.getByRole("button", { name: "Inspect parent #85" }).click();
  await expect(inspector).toContainText("living room");
  await expect(question).toHaveValue("What is this?");
  await page.setViewportSize({ width: 390, height: 780 });
  await expect(inspector).toBeInViewport();
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(question).toHaveValue("What is this?");
  await page.getByRole("button", { name: "Element details" }).click();
  await expect(dimensions).toBeInViewport();
  await inspector.getByRole("button", { name: "Clear selection" }).click();
  await expect(dimensions).toHaveCount(0);
  await expect(question).toBeInViewport();
  await page.getByRole("button", { name: "Find", exact: true }).click();
  const walls = page.getByRole("button", { name: /^Walls / });
  await walls.focus();
  await walls.press("Enter");
  await expect(walls).toBeFocused();
  await expect(page.locator(".matches [data-match=true]")).toHaveCount(4);
  await expect(search).toHaveValue("");
});

test("isolation has a visible exit after deselection and preserves earlier visibility", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("button", { name: /entry hall/i }).click();
  await elementAction(page, "Hide");
  await page.getByRole("button", { name: /living room/i }).click();
  await selected(page).getByRole("button", { name: "Isolate", exact: true }).click();
  await expect(page.getByText("Only living room")).toBeVisible();
  await selected(page).getByRole("button", { name: "Show surroundings" }).click();
  await expect(page.getByRole("button", { name: "1 hidden Show all" })).toBeVisible();
  await elementAction(page, "Isolate");
  await expect(page.getByText("Only living room")).toBeVisible();
  await page.getByRole("button", { name: "Element actions" }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Hide" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Clear selection" }).click();
  await page.getByRole("button", { name: "Exit isolation" }).click();
  await expect(page.getByRole("button", { name: "Exterior" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: "1 hidden Show all" }).click();
  await expect(page.locator(".tree-item [aria-label=Hidden]")).toHaveCount(0);
  await page.getByRole("button", { name: /living room/i }).click();
  await page.keyboard.press("i");
  await expect(page.getByRole("button", { name: "Exit isolation" })).toBeVisible();
  await page.keyboard.press("i");
  await expect(page.getByRole("button", { name: "Exit isolation" })).toHaveCount(0);
  await expect(selected(page)).toContainText("#85");
});

test("Find isolation follows the results without resetting visibility or the camera", async ({
  page,
}) => {
  await open(page);
  const toggle = page.getByRole("button", { name: "Isolate results" });
  const status = page.locator(".isolation-status");
  const category = (name: string) => page.getByRole("button", { name: new RegExp(`^${name} `) });
  await page.getByRole("button", { name: /entry hall/i }).click();
  await elementAction(page, "Hide");
  await page.getByRole("button", { name: "Clear selection" }).click();
  await category("Walls").click();
  await expect(status).toHaveCount(0);
  await toggle.click();
  await expect(status).toContainText("4 isolated");
  await category("Furniture").click();
  await expect(status).toContainText("Only kitchen");
  await page.locator('.tree-item[data-element="116"]').click();
  await expect(selected(page)).toContainText("#116");
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await toggle.click();
  await expect(page.getByRole("button", { name: "1 hidden Show all" })).toBeVisible();
  await category("Walls").click({ button: "right" });
  await page.getByRole("dialog").getByRole("button", { name: "Isolate class" }).click();
  await expect(status).toContainText("4 isolated");
  await expect(selected(page)).toHaveCount(0);
  await page.getByRole("searchbox").fill("#158");
  await expect(status).toContainText("Only house - outer wall");
  await category("All objects").click();
  await expect(status).toHaveCount(0);
  await expect(toggle).toBeDisabled();
  await category("Walls").click();
  await toggle.click();
  await page.getByRole("button", { name: "Reset view", exact: true }).click();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(status).toHaveCount(0);
  await expect(page.locator(".tree-item [aria-label=Hidden]")).toHaveCount(0);
});

test("isolating filtered rooms excludes unassessed rooms and exits for empty results", async ({
  page,
}) => {
  await open(page);
  await load(page, fixture);
  await page.getByRole("button", { name: "Interior" }).click();
  await page.getByText("Filters", { exact: true }).click();
  await page.getByLabel("Recorded use").fill("Meeting");
  await page.getByLabel("Net area above").fill("20");
  await page.getByRole("button", { name: "Apply filters" }).click();
  const toggle = page.getByRole("button", { name: "Isolate results" });
  await toggle.click();
  await expect(page.locator(".isolation-status")).toContainText("Only Cedar");
  await page.getByRole("searchbox").fill("not-a-room");
  await expect(page.locator(".isolation-status")).toHaveCount(0);
  await expect(toggle).toBeDisabled();
});

test("every IFC class is browsable; context actions use the clicked occurrence", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("button", { name: "Interior" }).click();
  await page.getByRole("button", { name: "Show all 11" }).click();
  await expect(page.locator(".find-types button")).toHaveCount(11);
  await expect(page.locator(".matches [data-match=true]")).toHaveCount(2);
  const toggle = page.getByRole("button", { name: "Show fewer" });
  const first = page.getByRole("button", { name: /^Rooms / });
  const settled = () =>
    page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
  await settled();
  const original = await first.boundingBox();
  await toggle.click();
  await page.getByRole("button", { name: "Show all 11" }).click();
  await toggle.click();
  await expect(page.locator(".find-types button")).toHaveCount(6);
  await settled();
  expect(await first.boundingBox()).toEqual(original);
  await page.getByRole("button", { name: "Show all 11" }).click();
  await page.getByRole("button", { name: /^Chimneys/ }).click();
  await expect(toggle).toBeVisible();
  await expect(page.locator(".tree-item[data-match=true]")).toContainText("#220");
  await page.getByRole("button", { name: "All objects (20)" }).click();
  const room = page.getByRole("button", { name: /living room/i });
  await room.click({ button: "right" });
  await page.getByRole("dialog").getByRole("button", { name: "Isolate" }).click();
  await expect(page.getByText("Only living room")).toBeVisible();
  await page.getByRole("button", { name: "Exit isolation" }).click();
  const canvas = page.locator("canvas");
  await canvas.click({ button: "right", position: { x: 535, y: 344 } });
  await expect(page.getByRole("dialog")).toContainText("#85");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(selected(page)).toHaveCount(0);
  await page.getByRole("button", { name: /kitchen.*#116/i }).click({ button: "right" });
  await page.getByRole("dialog").getByRole("button", { name: "Focus" }).click();
  await expect(selected(page)).toContainText("#116");
});

test("Reset view recovers a hidden element after clearing selection and collapsing Find", async ({
  page,
}) => {
  await open(page);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("Interior").click();
  await page.getByRole("button", { name: /living room/i }).click();
  await elementAction(page, "Hide");
  await button("Clear selection").click();
  await button("Hide panel").click();
  await button("Explode components").click();
  await expect(button("Exterior")).toHaveCount(0);
  await expect(button("1 hidden Show all")).toBeVisible();
  await button("Reset view").click();
  await expect(button("Exterior")).toHaveAttribute("aria-pressed", "true");
  await expect(button("1 hidden Show all")).toHaveCount(0);
  await expect(button("Explode components")).toHaveAttribute("aria-pressed", "false");
  await expect(selected(page)).toHaveCount(0);
});

test("model names remain text, not HTML or commands", async ({ page }) => {
  await open(page);
  const name = "<img src=x onerror=alert(1)> reset the view";
  await page
    .locator("input")
    .first()
    .setInputFiles({
      name: "untrusted.ifc",
      mimeType: "text/plain",
      buffer: Buffer.from(readFileSync(house, "utf8").replaceAll("'living room'", `'${name}'`)),
    });
  await expect(page.locator(".results")).toContainText(name);
  await expect(page.locator("img")).toHaveCount(0);
});

test("the repeated windows remain separate picks after moving storeys; class colors and reset are reversible", async ({
  page,
}) => {
  await open(page);
  await load(page, fixture);
  await expect(page.getByRole("button", { name: "Exterior" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const canvas = page.locator("canvas");
  await canvas.click({ position: { x: 325, y: 466 } });
  await expect(selected(page)).toContainText("#201");
  await page.getByRole("button", { name: "Fit model" }).click();
  await canvas.click({ position: { x: 195, y: 327 } });
  await expect(selected(page)).toContainText("#202");
  await page.clock.install();
  await page.getByRole("button", { name: "Separate floors" }).click();
  await page.clock.fastForward(600);
  await canvas.click({ position: { x: 228, y: 536 } });
  await expect(selected(page)).toContainText("#201");
  await page.getByRole("button", { name: "Fit model" }).click();
  await canvas.click({ position: { x: 228, y: 264 } });
  await expect(selected(page)).toContainText("#202");
  await page.getByRole("button", { name: "Element actions" }).click();
  await expect(page.getByRole("dialog").getByRole("button")).toHaveText([
    "Focus",
    "Hide",
    "Isolate",
  ]);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Color by class" }).click();
  await expect(page.locator(".legend")).toContainText("IfcWindow");
  await page.getByRole("button", { name: "Reset view" }).click();
  await expect(page.locator(".legend")).toHaveCount(0);
  await page.getByRole("button", { name: "Interior" }).click();
  await expect(page.locator(".matches [data-match=true]")).toHaveCount(4);
  await expect(page.locator(".results")).toContainText("60 m²");
});

test("confirming a name proxy is a separate operation from filtering on room use", async ({
  page,
}) => {
  await open(page);
  await ask(page, "Show meeting rooms");
  await expect(page.getByRole("log")).toContainText("Search names instead");
  await page.getByLabel("Name contains").fill("living");
  await page.getByRole("button", { name: "Confirm name search" }).click();
  await expect(page.locator(".matches [data-match=true]")).toHaveCount(1);
  await expect(page.locator(".criteria")).toContainText("Name: living");
  await expect(page.locator(".matches [data-match=true]")).toContainText("#85");
});

async function compareMeetingRooms(page: Page) {
  await page.getByText("Filters", { exact: true }).click();
  await page.locator('select[name="ifcClass"]').selectOption("IfcSpace");
  await page.getByLabel("Recorded use").fill("Meeting");
  await page.getByLabel("Net area above").fill("20");
  await page.getByLabel("Group by storey").check();
  await page.getByRole("button", { name: "Apply filters" }).click();
  return page.getByRole("region", { name: "Storey comparison" });
}

test("grouped rooms compare storeys by known area and inspect matches and unresolved rooms", async ({
  page,
}) => {
  await open(page);
  await load(page, fixture);
  const results = page.locator(".results");
  await expect(results.locator(".comparison")).toHaveCount(0);
  const comparison = await compareMeetingRooms(page);
  const levels = comparison.locator("li");
  await expect(levels).toHaveCount(3);
  await expect(comparison.locator("li[data-leader]")).toHaveCount(1);
  const leader = comparison.locator('li[data-storey="40"]');
  await expect(leader).toHaveAttribute("data-leader", "true");
  await expect(leader).toContainText("Most known area");
  await expect(leader).toContainText("21 m²");
  await expect(leader).toContainText("1 with unknown area");
  await expect(comparison.locator('li[data-storey="30"]')).toContainText("No matches");
  await expect(comparison.locator('li[data-storey="unassigned"]')).toContainText("Unassigned");
  await expect(comparison).toContainText("Not counted: 1 unresolved candidate");
  const matches = results.locator(".matches [data-match=true]");
  await expect(matches).toHaveCount(1);
  await leader.locator(".level-body > .room", { hasText: "#103" }).click();
  await expect(selected(page)).toContainText("#103");
  await expect(leader.locator(".level-body > .room[aria-pressed=true]")).toContainText("#103");
  await leader.locator(".level-unresolved > summary").click();
  await leader.locator(".level-unresolved .room", { hasText: "#104" }).click();
  await expect(selected(page)).toContainText("#104");
  await expect(selected(page)).toContainText("Maple");
  await expect(leader).toHaveAttribute("data-leader", "true");
  await expect(matches).toHaveCount(1);
  const search = page.getByRole("searchbox", { name: "Search model" });
  await search.fill("Cedar");
  await search.press("Enter");
  await expect(results.locator(".matches [data-match=true]")).toHaveCount(2);
  await expect(comparison).toHaveCount(0);
});

const real = "fixtures/office/ARK_NordicLCA_Office_Concrete_BuildingPermit_Archicad.ifc";
if (process.env.STRATA_OFFICE === "1")
  test("the real office ranks Level_04 first and keeps unresolved use per storey", async ({
    page,
  }) => {
    test.setTimeout(45000);
    await open(page);
    await load(page, real);
    const comparison = await compareMeetingRooms(page);
    await expect(comparison.locator("li")).toHaveCount(10);
    await expect(comparison.locator("li[data-leader]")).toHaveCount(1);
    const leader = comparison.locator('li[data-storey="150165"]');
    await expect(leader).toHaveAttribute("data-leader", "true");
    await expect(leader).toContainText("Level_04");
    await expect(leader).toContainText("94.280387 m²");
    await expect(leader).toContainText("4 matches, 6 with unknown use");
    const leading = leader.locator(".level-body > .room code");
    await expect(leading).toHaveCount(4);
    expect((await leading.allTextContents()).toSorted()).toEqual([
      "#54266",
      "#54277",
      "#54432",
      "#54506",
    ]);
    await expect(comparison).toContainText("63 unresolved candidates");
    await expect(comparison.locator('li[data-storey="150078"]')).toContainText(
      "No matches, 12 with unknown use",
    );
    await expect(comparison.locator('li[data-storey="150076"]')).toContainText("No matches");
    await leader.locator(".level-body > .room", { hasText: "#54506" }).click();
    await expect(selected(page)).toContainText("#54506");
    await expect(leader).toHaveAttribute("data-leader", "true");
    await expect(page.locator(".matches [data-match=true]")).toHaveCount(9);
  });
if (process.env.STRATA_OFFICE === "1")
  test("the real office matches its independent key through both inputs", async ({ page }) => {
    test.setTimeout(45000);
    const key = JSON.parse(readFileSync("fixtures/office/expected.json", "utf8"));
    expect(createHash("sha256").update(readFileSync(real)).digest("hex")).toBe(key.sha256);
    await open(page);
    await load(page, real);
    await page.getByRole("button", { name: "Interior" }).click();
    await page.getByText("Filters", { exact: true }).click();
    await page.getByLabel("Recorded use").fill("Meeting");
    await page.getByLabel("Net area above").fill("20");
    await page.getByRole("button", { name: "Apply filters" }).click();
    const ids = async () =>
      (await page.locator(".matches [data-match=true] code").allTextContents()).toSorted();
    const expected = key.matches.map((m: { id: number }) => `#${m.id}`).toSorted();
    expect(await ids()).toEqual(expected);
    await ask(page, "Show meeting rooms over 20 m²");
    await expect(page.getByRole("log")).toContainText("204.894491 m²");
    await page.getByRole("button", { name: "View results" }).click();
    expect(await ids()).toEqual(expected);
    await page.locator(".matches [data-match=true]").filter({ hasText: "#54506" }).click();
    await expect(selected(page)).toContainText("#54506");
    await expect(page.getByRole("button", { name: /#54506/, pressed: true })).toBeInViewport({
      ratio: 0.95,
    });
    await page.getByRole("button", { name: "Find", exact: true }).click();
    await page.getByRole("button", { name: "Separate floors" }).click();
    await page.getByRole("button", { name: "Reset view" }).click();
    expect(await ids()).toEqual(expected);
  });
