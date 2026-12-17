import { defineConfig } from "@playwright/test";
import browser from "../playwright.config";

const batch = process.env.STRATA_ASK_CONSENT;
const investigation = ["pilot", "extended", "flagship"].includes(batch ?? "");
export default defineConfig(browser, {
  testDir: ".",
  testMatch: investigation
    ? "investigation.pw.ts"
    : batch === "complex"
      ? "complex.pw.ts"
      : "ask.pw.ts",
  reporter: investigation
    ? [["list"], ["json", { outputFile: `.local/${batch}-${Date.now()}.json` }]]
    : "list",
  workers: 1,
  retries: 0,
  timeout: 240000,
  outputDir: ".local/ask",
  use: { screenshot: "off", trace: "off", video: "off" },
});
