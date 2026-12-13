// Takes screenshots of the app running on the records in DRAFT_PREP_DATA_DIR (real, derived data).
//
//   DRAFT_PREP_DATA_DIR=<folder> npm run local:shots -- <output folder outside this repository> //     [--opponents "FlyQuest,LYON"] [--lanes bot,top] [--ranges default,season,all] [--prefix extra-]
//
// For each opponent it shoots three patch ranges: the app default, every patch of the newest season
// in the data, and every patch. The pictures contain derived data from a provider whose licence
// forbids publishing it, so this script refuses to write inside the repository.
import { execSync, spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

process.env.PLAYWRIGHT_BROWSERS_PATH = "0";
const { chromium } = await import("@playwright/test");

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : fallback;
};
const outArg = args.find((arg, i) => !arg.startsWith("--") && !args[i - 1]?.startsWith("--"));
const dataDir = process.env.DRAFT_PREP_DATA_DIR?.trim();

if (!dataDir || !outArg) {
  console.error('Usage: DRAFT_PREP_DATA_DIR=<folder> npm run local:shots -- <output folder> [--opponents "A,B"] [--lanes bot,top]');
  process.exit(1);
}
const outDir = path.resolve(outArg);
const relative = path.relative(repo, outDir);
if (relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative))) {
  console.error(`Refusing to write into the repository (${outDir}). Real-data screenshots stay outside it.`);
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });

const opponents = option("opponents", "FlyQuest,LYON").split(",").map((name) => name.trim());
const lanes = option("lanes", "bot,top").split(",").map((lane) => lane.trim());
const ranges = option("ranges", "default,season,all").split(",").map((range) => range.trim());
const prefix = option("prefix", "");
const port = 4178;
const base = `http://localhost:${port}`;

execSync("npm run build", { cwd: repo, stdio: "inherit" });

const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--port", String(port), "--strictPort"], {
  cwd: repo,
  env: { ...process.env, DRAFT_PREP_DATA_DIR: dataDir },
  stdio: "ignore",
});

async function waitForServer() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`${base}/api/source`);
      if (response.ok) return;
    } catch {
      // Not up yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("The preview server did not start.");
}

const slug = (text) => text.toLowerCase().replace(/[^a-z0-9.]+/g, "-").replace(/^-|-$/g, "");

try {
  await waitForServer();
  const browser = await chromium.launch();
  let count = 0;
  for (const opponent of opponents) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(base);
    await page.waitForSelector(".lane-column");

    const optionValue = await page
      .locator("#opponent-select option", { hasText: opponent })
      .first()
      .getAttribute("value");
    if (!optionValue) throw new Error(`Opponent not found: ${opponent}`);
    await page.locator("#opponent-select").selectOption(optionValue);

    const patches = await page.locator("#patch-from-select option").evaluateAll((nodes) => nodes.map((node) => node.value));
    const season = patches.at(-1).split(".")[0];
    const steps = [
      { name: "default", key: "app-default", from: undefined },
      { name: "season", key: `all-${season}x`, from: patches.find((patch) => patch.startsWith(`${season}.`)) },
      { name: "all", key: "all-patches", from: patches[0] },
    ].filter((step) => ranges.includes(step.name));

    for (const step of steps) {
      if (step.from) {
        await page.getByLabel("Patches up to").selectOption(patches.at(-1));
        await page.locator("#patch-from-select").selectOption(step.from);
      }
      await page.waitForTimeout(200);
      const from = await page.locator("#patch-from-select").inputValue();
      const to = await page.getByLabel("Patches up to").inputValue();
      for (const lane of lanes) {
        // The lane's match scene (its evidence game and map), then back to the lane compare for the next lane.
        await page.locator(`.lane-column[data-lane="${lane}"] .secondary`).click();
        await page.waitForSelector(".scene-screen");
        await page.waitForTimeout(150);
        count += 1;
        const file = `${prefix}${String(count).padStart(2, "0")}-${slug(opponent)}-${step.key}-${from}-to-${to}-${lane}.png`;
        await page.screenshot({ path: path.join(outDir, file), fullPage: true });
        console.log(file);
        await page.locator('.screen-nav .tab[data-screen="lanes"]').click();
        await page.waitForSelector(".lane-column");
      }
    }
    await page.close();
  }
  await browser.close();
} finally {
  server.kill();
}
