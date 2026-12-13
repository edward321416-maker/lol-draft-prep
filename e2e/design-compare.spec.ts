import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

// Compares the three screen layouts on the virtual games (npm run design:compare).
//   A: lane strip with a side panel for the selected lane.
//   B: one table, a row per lane.
//   C: three lane columns.
// For each layout and screen size it records which of the 20 facts a coach needs for a decision are on screen
// without scrolling or clicking, how many clicks it takes to see the rest, how many clicks it takes to open the
// scenes of a candidate in another lane, and how far the memo is from the top. Screenshots go to docs/design-candidates/.
const outDir = path.join(import.meta.dirname, "..", "docs", "design-candidates");
const layouts = ["a", "b", "c"] as const;
const sizes = [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 390, height: 844 },
];
const LANE_LABEL: Record<string, string> = { top: "Top", mid: "Mid" };
// 6 exact-matchup counts, 5 gold leads (the bot lane's two candidates share one ADC lead), 3 pressures, 3 usual picks, 3 edge lines
const FACTS_TOTAL = 20;

interface FactProbe {
  id: string;
  inViewport: boolean;
}

async function probeFacts(page: Page): Promise<FactProbe[]> {
  return page.evaluate(() => {
    const height = window.innerHeight;
    const out: { id: string; inViewport: boolean }[] = [];
    document.querySelectorAll<HTMLElement>("[data-fact]").forEach((element) => {
      const lane = element.closest<HTMLElement>("[data-lane]")?.dataset.lane ?? "?";
      const type = element.dataset.fact!;
      const slot = ["count", "lead"].includes(type)
        ? (element.closest<HTMLElement>("[data-slot]")?.dataset.slot ?? "?")
        : "-";
      const box = element.getBoundingClientRect();
      if (box.width > 0 && box.height > 0) {
        out.push({ id: `${type}:${lane}:${slot}`, inViewport: box.top >= 0 && box.bottom <= height });
      }
    });
    return out;
  });
}

test.describe.configure({ mode: "serial" });

const rows: string[] = [];
const metrics: Record<string, unknown> = {};

for (const layout of layouts) {
  for (const size of sizes) {
    test(`layout ${layout} at ${size.width}x${size.height}`, async ({ page }) => {
      mkdirSync(outDir, { recursive: true });
      await page.setViewportSize(size);
      await page.goto(`/?layout=${layout}`);
      await page.locator(".map-clock").waitFor();
      const tag = `${layout}-${size.width}x${size.height}`;
      await page.screenshot({ path: path.join(outDir, `${tag}-first-screen.png`) });
      await page.screenshot({ path: path.join(outDir, `${tag}-full.png`), fullPage: true });

      const first = await probeFacts(page);
      const seen = new Set(first.map((fact) => fact.id));
      const onScreen = new Set(first.filter((fact) => fact.inViewport).map((fact) => fact.id));

      // Clicks needed to bring every lane's facts into the page (a layout that shows all lanes needs none).
      let clicksToAll = 0;
      for (const lane of ["top", "mid"]) {
        if (seen.size >= FACTS_TOTAL) break;
        await page.locator(`.lane[data-lane="${lane}"], .lane-column-head`, { hasText: LANE_LABEL[lane] }).first().click();
        clicksToAll += 1;
        for (const fact of await probeFacts(page)) seen.add(fact.id);
      }

      // Clicks needed to open the scenes of candidate B in the top lane from a fresh page.
      await page.goto(`/?layout=${layout}`);
      await page.locator(".map-clock").waitFor();
      let clicksToScene = 0;
      if (layout === "a") {
        await page.locator('.lane[data-lane="top"]').click();
        clicksToScene += 1;
      }
      await page.locator('.candidate[data-lane="top"][data-slot="1"] .evidence-choice').click();
      clicksToScene += 1;
      await expect(page.getByRole("heading", { name: "Match scene" })).toBeVisible();
      const memoTop = await page
        .locator("#memo-text")
        .evaluate((element) => element.getBoundingClientRect().top + window.scrollY);
      const pageHeight = await page.evaluate(() => document.documentElement.scrollHeight);

      metrics[tag] = {
        factsOnFirstScreen: onScreen.size,
        factsInPage: first.length,
        clicksToSeeAll: clicksToAll,
        clicksToOpenScenes: clicksToScene,
        memoFromTop: Math.round(memoTop),
        pageHeight,
      };
      rows.push(
        `| ${layout.toUpperCase()} | ${size.width}x${size.height} | ${onScreen.size} / ${FACTS_TOTAL} | ${clicksToAll} | ${clicksToScene} | ${Math.round(memoTop)} px | ${pageHeight} px |`,
      );
    });
  }
}

test.afterAll(() => {
  const table = [
    "| Layout | Screen | Facts on the first screen | Clicks to see all 20 facts | Clicks to open top-lane B scenes | Memo from the top | Page height |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...rows,
  ].join("\n");
  writeFileSync(path.join(outDir, "metrics.md"), `${table}\n`);
  writeFileSync(path.join(outDir, "metrics.json"), `${JSON.stringify(metrics, null, 2)}\n`);
  console.log(`\n${table}`);
});
