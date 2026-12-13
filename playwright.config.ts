import { defineConfig, devices } from "@playwright/test";

// The browser installed by `npm run e2e:install` lives in node_modules, not in a user-wide cache,
// so a PLAYWRIGHT_BROWSERS_PATH set elsewhere in the shell must not redirect these runs.
process.env.PLAYWRIGHT_BROWSERS_PATH = "0";

const port = 4179;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
  },
  webServer: {
    command: `npm run build && npm run preview -- --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    timeout: 120_000,
    // Always the virtual fixtures, whatever the shell has set.
    env: { DRAFT_PREP_DATA_DIR: "" },
  },
  projects: [
    {
      name: "e2e",
      testMatch: ["flow.spec.ts", "screen.spec.ts"],
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "designs",
      testMatch: "design-compare.spec.ts",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      // The offline demo, opened as a file; run it with `npm run demo:verify` (it builds and checks the file first).
      name: "demo",
      testMatch: /offline-demo.*\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "screenshots",
      testMatch: "screenshots.spec.ts",
      // One zone, so the saved-at time of the demo memo reads the same on every machine.
      use: { ...devices["Desktop Chrome"], timezoneId: "UTC" },
    },
  ],
});
