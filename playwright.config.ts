import { defineConfig } from "@playwright/test";

/**
 * End-to-end tests. They drive the Chrome already on the machine against a
 * running dev server (npm run dev) and never spend money: every call that
 * would generate an image or ask a model is answered by a fixture in e2e/.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    channel: "chrome",
    viewport: { width: 1440, height: 900 },
    screenshot: "only-on-failure",
  },
});
