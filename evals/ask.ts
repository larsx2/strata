import { expect, type Page } from "@playwright/test";
import { decodeChatRequest, parseChatReply } from "../src/assistant/chat";

export async function ask(page: Page, prompt: string) {
  const question = page.getByRole("textbox", { name: "Question", exact: true });
  await question.fill(prompt);
  const response = page.waitForResponse("**/api/chat", { timeout: 95000 });
  await question.press("Enter");
  const result = await response;
  expect(result.status()).toBe(200);
  await expect(question).toBeEditable();
  return {
    request: decodeChatRequest(result.request().postDataJSON()),
    reply: parseChatReply(await result.json()),
  };
}
