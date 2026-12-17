import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import type { ChatRequest } from "../src/assistant/chat";

async function openAsk(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("button", { name: /living room/i })).toBeVisible();
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  return page.getByRole("textbox", { name: "Question", exact: true });
}

test("a static server never receives the draft or model context", async ({ page }) => {
  const posts: string[] = [];
  await page.route("**/api/chat/ready", (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: "" }),
  );
  await page.route("**/api/chat", async (route) => {
    posts.push(route.request().method());
    await route.fulfill({ status: 404 });
  });
  const input = await openAsk(page);
  await input.fill("Describe the ground floor");
  await input.press("Enter");
  await expect(page.locator(".chat-error")).toContainText("local Strata server");
  await expect(input).toHaveValue("Describe the ground floor");
  expect(posts).toEqual([]);
});

// Hold the final asynchronous read so that even a nearly finished image crosses the switch.
async function holdImage(page: Page) {
  const pending = await page.evaluateHandle(() => {
    const started = Promise.withResolvers<void>();
    const resume = Promise.withResolvers<void>();
    const done = Promise.withResolvers<void>();
    const Reader = window.FileReader;
    window.FileReader = class extends Reader {
      override readAsDataURL(blob: Blob) {
        window.FileReader = Reader;
        this.addEventListener("loadend", () => done.resolve());
        started.resolve();
        void resume.promise.then(() => super.readAsDataURL(blob));
      }
    };
    return { started: started.promise, resume: resume.resolve, done: done.promise };
  });
  await page.getByRole("button", { name: "Capture view" }).click();
  await pending.evaluate((gate) => gate.started);
  return async () => {
    await pending.evaluate((gate) => {
      gate.resume();
      return gate.done;
    });
    await pending.dispose();
  };
}

test("an unfinished first image cannot follow a new chat or a restored thread", async ({
  page,
}) => {
  const sent: ChatRequest[] = [];
  await page.route("**/api/chat", async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({ json: { answer: "OK" } });
  });
  const input = await openAsk(page);
  const send = async (prompt: string) => {
    await input.fill(prompt);
    await input.press("Enter");
    await expect(input).toBeEditable();
    await expect(page.getByRole("log")).toContainText(prompt);
  };
  await send("First thread");
  const cancel = page.getByRole("button", { name: "Cancel image processing" });
  const first = await holdImage(page);
  await page.getByRole("button", { name: "New chat" }).click();
  await expect(cancel).toBeHidden();
  await first();
  await send("Second thread");
  expect(sent[1]).toMatchObject({ prompt: "Second thread", history: [] });
  expect(sent[1]).not.toHaveProperty("image");

  const second = await holdImage(page);
  await page.getByRole("button", { name: "Conversation history" }).click();
  await page.getByRole("button", { name: "First thread" }).click();
  await expect(cancel).toBeHidden();
  await second();
  await send("Back in the first");
  expect(sent[2]?.history).toEqual([{ question: "First thread", answer: "OK" }]);
  expect(sent[2]).not.toHaveProperty("image");
});

test("review and the next request omit model paths even after reopening a conversation", async ({
  page,
}) => {
  const sent: ChatRequest[] = [];
  await page.route("**/api/chat", async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({
      json: { answer: "Inspecting #102.", intent: { action: "inspect", id: 102 } },
    });
  });
  const input = await openAsk(page);
  const office = readFileSync("fixtures/controlled/office.ifc", "utf8")
    .replace("'Birch'", "'Birch /private/site/secret.ifc'")
    .replace("'Meeting'", "'Meeting file:///private/secret.pdf'");
  await page.locator("header input[type=file]").setInputFiles({
    name: "review.ifc",
    mimeType: "application/octet-stream",
    buffer: Buffer.from(office),
  });
  await expect(page.getByRole("button", { name: /Birch/ })).toBeVisible();
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await input.fill("Inspect #102");
  await input.press("Enter");
  await expect(page.getByRole("log")).toContainText("Birch /private/site/secret.ifc");
  await page.getByRole("button", { name: "New chat" }).click();
  await page.getByRole("button", { name: "Conversation history" }).click();
  await page.getByRole("button", { name: "Inspect #102" }).click();
  await input.fill("What is its use?");
  await page.getByRole("button", { name: "What ChatGPT receives" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("Exact model text").click();
  await expect(dialog).not.toContainText(/private|secret/);
  const reviewed = await dialog
    .locator("details")
    .filter({ hasText: "Exact model text" })
    .locator("pre")
    .innerText();
  expect(reviewed).toContain("Meeting");
  await dialog.getByRole("button", { name: "Close" }).click();
  await input.press("Enter");
  await expect.poll(() => sent[1]?.context).toBe(reviewed);
  expect(JSON.stringify(sent)).not.toMatch(/private|secret/);
  expect(sent[1]?.history[0]?.answer).toContain("Birch");
  expect(sent[1]?.history[0]?.answer).toContain("IfcSpace #102");
});
