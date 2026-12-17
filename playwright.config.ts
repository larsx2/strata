import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:4173";
export default defineConfig({
  testDir: "screens",
  testMatch: "**/*.pw.ts",
  use: {
    baseURL,
    channel: "chrome",
    viewport: { width: 1440, height: 900 },
    screenshot: "only-on-failure",
  },
  webServer: {
    cwd: import.meta.dirname,
    command: "bun --bun vp preview --host 127.0.0.1 --port 4173 --strictPort",
    url: baseURL,
  },
});
