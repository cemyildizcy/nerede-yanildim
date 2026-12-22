import { defineConfig, devices } from "@playwright/test";

const channel = process.env.PW_CHANNEL || undefined;
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  workers: 6,
  fullyParallel: true,
  reporter: "list",
  use: { baseURL: "http://localhost:3220", channel, locale: "tr-TR", serviceWorkers: "block" },
  webServer: { command: "npm run start", url: "http://localhost:3220", reuseExistingServer: true },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel, viewport: { width: 1440, height: 900 } } },
    { name: "phone", use: { ...devices["Pixel 7"], channel, viewport: { width: 390, height: 844 } } },
  ],
});
