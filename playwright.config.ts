import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/integration",
  workers: 1,
  timeout: 30000,
  use: {
    headless: true,
    launchOptions: { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH },
    screenshot: "off",
    trace: "off",
    video: "off",
  },
  webServer: {
    command: "npm run mock",
    url: "http://127.0.0.1:4173/ACME/job",
    reuseExistingServer: false,
  },
});
