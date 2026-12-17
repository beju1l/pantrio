import { defineConfig } from "@playwright/test";
export default defineConfig({
  workers: 1,
  testDir: "e2e",
  timeout: 45000,
  use: {
    baseURL: process.env.TEST_URL || "http://127.0.0.1:8788",
    channel: process.env.BROWSER_CHANNEL || "msedge",
    viewport: { width: 1280, height: 850 },
  },
});
