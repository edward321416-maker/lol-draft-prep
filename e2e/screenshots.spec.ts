import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { prepareBoard } from "./support";

// Run with `npm run screenshots`. Virtual data only: the fixtures are the only source here.
// English captures go to docs/screenshots/, Korean ones to docs/screenshots/ko/: the three screens at four widths.
const root = path.join(import.meta.dirname, "..", "docs", "screenshots");
const sizes = [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 820, height: 1000 },
  { width: 390, height: 844 },
];

/**
 * The demo memo is typed here, never taken from or written over a coach's own memos. It names the jungler that the League
 * reference game on screen actually shows, so the text and the scene cannot disagree.
 */
const memoText = {
  en: (jungler: string) =>
    `Lulu has no games of theirs to lean on; the reference game shows ${jungler} joining at 3:42 and again at 4:18. Ward the river before 3:30 and do not read it as the opponent's own habit.`,
  ko: (jungler: string) =>
    `룰루는 상대 자료가 없어요. 참고 경기에서는 ${jungler}가 3:42에 합류하고 4:18에 다시 합류해요. 3:30 전에 강가 와드를 두고, 이것을 상대 팀의 습관으로 읽지는 않아요.`,
};

for (const locale of ["en", "ko"] as const) {
  for (const size of sizes) {
    test(`screenshots in ${locale} at ${size.width}x${size.height}`, async ({ page }) => {
      const suffix = `${size.width}x${size.height}`;
      const outDir = locale === "en" ? root : path.join(root, "ko");
      mkdirSync(outDir, { recursive: true });
      // From the top of the page every time: sticky panels and the scroll left by earlier clicks must not change a capture.
      const shot = async (name: string) => {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
        await page.screenshot({ path: path.join(outDir, `${name}-${suffix}.png`), fullPage: true });
      };

      // A fixed clock and zone, so the "saved at" time in the memo list does not change between runs.
      await page.clock.setFixedTime(new Date("2026-12-13T09:00:00Z"));
      await page.setViewportSize(size);
      await page.goto("/");
      await page.locator(".lane-column").first().waitFor();
      if ((await page.locator("html").getAttribute("lang")) !== locale) await page.locator(".locale-switch").click();
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await shot("01-lane-compare");

      await prepareBoard(page);
      await expect(page.getByTestId("board-summary")).toHaveAttribute("data-scope", "league");
      await shot("02-ban-pick-board");

      // The League reference scene at 4:18, with the memo saved: the first involvement stays 3:42, the current scene is 4:18.
      await page.getByTestId("open-scene").click();
      await page.getByTestId("scene-screen").waitFor();
      await page.locator('.event[data-time="258"]').click();
      await expect(page.locator(".map-clock")).toHaveText("4:18");
      const verdict = (await page.locator(".verdict").innerText()).match(/\(([^)]+)\)/);
      expect(verdict, "the verdict names the opponent jungler").not.toBeNull();
      await page.locator("#memo-text").fill(memoText[locale](verdict![1]!));
      await page.locator(".memo button").click();
      await page.locator(".memo-item").first().waitFor();
      await shot("03-match-scene");
    });
  }
}
