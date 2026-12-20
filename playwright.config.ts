import { defineConfig, devices } from "@playwright/test";

// The browser installed by `npm run e2e:install` lives in node_modules, not in a user-wide cache,
// so a PLAYWRIGHT_BROWSERS_PATH set elsewhere in the shell must not redirect these runs.
process.env.PLAYWRIGHT_BROWSERS_PATH = "0";

const port = 4179;
// The same app with one virtual game given a long list of scenes (vite.longlist.config.ts), for e2e/long-list.spec.ts only.
const longPort = 4180;
const e2eSpecs = ["flow.spec.ts", "flow-ko.spec.ts", "memo-once.spec.ts", "screen.spec.ts", "text-flow.spec.ts", "pro-draft.spec.ts", "scene-focus.spec.ts", "source-fallback.junie.spec.ts", "narrow-map.junie.spec.ts"];

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: `npm run build && npm run preview -- --port ${port} --strictPort`,
      url: `http://localhost:${port}`,
      reuseExistingServer: false,
      timeout: 120_000,
      // Always the virtual fixtures, whatever the shell has set.
      env: { DRAFT_PREP_DATA_DIR: "" },
    },
    {
      command: `npx vite --config vite.longlist.config.ts --port ${longPort} --strictPort`,
      url: `http://localhost:${longPort}`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { DRAFT_PREP_DATA_DIR: "" },
    },
  ],
  projects: [
    {
      name: "e2e",
      testMatch: e2eSpecs,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      // The same suite in the browsers installed on this machine (npm run test:browsers); they are not downloaded by this project.
      name: "edge",
      testMatch: e2eSpecs,
      use: { ...devices["Desktop Edge"], channel: "msedge", viewport: { width: 1440, height: 900 } },
    },
    {
      name: "chrome",
      testMatch: e2eSpecs,
      use: { ...devices["Desktop Chrome"], channel: "chrome", viewport: { width: 1440, height: 900 } },
    },
    {
      // A game with many scenes: the list of scenes is cut to the first screen and keeps the open scene in view inside itself.
      name: "long-list",
      testMatch: "long-list.spec.ts",
      use: { ...devices["Desktop Chrome"], baseURL: `http://localhost:${longPort}`, viewport: { width: 1440, height: 900 } },
    },
    {
      name: "long-list-edge",
      testMatch: "long-list.spec.ts",
      use: { ...devices["Desktop Edge"], channel: "msedge", baseURL: `http://localhost:${longPort}`, viewport: { width: 1440, height: 900 } },
    },
    {
      name: "long-list-chrome",
      testMatch: "long-list.spec.ts",
      use: { ...devices["Desktop Chrome"], channel: "chrome", baseURL: `http://localhost:${longPort}`, viewport: { width: 1440, height: 900 } },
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
