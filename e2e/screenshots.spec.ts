import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

// Run with `npm run screenshots`. Virtual data only: the fixtures are the only source here.
// English captures go to docs/screenshots/, Korean ones to docs/screenshots/ko/.
const root = path.join(import.meta.dirname, "..", "docs", "screenshots");
const sizes = [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 390, height: 844 },
];

/**
 * The demo memo is typed here, never taken from or written over a coach's own memos. It names the jungler that the
 * League reference game on screen actually shows, so the text and the scene cannot disagree.
 */
const memoText = {
  en: (jungler: string) =>
    `Lulu peels the first dive. Hold the river ward until 3:30 and expect their jungler (${jungler} in this reference game) at the 4:18 fight.`,
  ko: (jungler: string) =>
    `룰루로 첫 다이브를 받아내요. 3:30까지 강가 와드를 지키고, 4:18 교전에는 상대 정글러(이 참고 경기에서는 ${jungler})가 온다고 보고 대비해요.`,
};

for (const locale of ["en", "ko"] as const) {
  for (const size of sizes) {
    test(`screenshots in ${locale} at ${size.width}x${size.height}`, async ({ page }) => {
      const suffix = `${size.width}x${size.height}`;
      const outDir = locale === "en" ? root : path.join(root, "ko");
      mkdirSync(outDir, { recursive: true });
      const shot = (name: string) => page.screenshot({ path: path.join(outDir, `${name}-${suffix}.png`), fullPage: true });

      // A fixed clock and zone, so the "saved at" time in the memo list does not change between runs.
      await page.clock.setFixedTime(new Date("2026-12-13T09:00:00Z"));
      await page.setViewportSize(size);
      await page.goto("/");
      await page.locator(".lane-column").first().waitFor();
      if (locale === "ko") {
        await page.getByRole("button", { name: /Language/ }).click();
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("라인 스카우팅");
      }
      await page.locator(".map-clock").waitFor();
      await shot("01-initial");

      // A candidate the opponent never faced: a League reference game opens.
      await page.locator('.candidate[data-lane="bot"][data-slot="1"] select').selectOption("Lulu");
      await page.getByTestId("league-reference").waitFor();
      await shot("02-league-reference");

      // A scene from the timeline: the game list says when the jungler first got involved, the badge says which scene is open.
      await page.locator('.event[data-time="258"]').click();
      await expect(page.locator(".map-clock")).toHaveText("4:18");
      await shot("03-timeline-scene");

      // A saved memo tied to that game and time. The jungler named in it is the one on screen.
      const verdict = (await page.locator(".verdict").innerText()).match(/\(([^)]+)\)/);
      expect(verdict, "the verdict names the opponent jungler").not.toBeNull();
      await page.locator("#memo-text").fill(memoText[locale](verdict![1]!));
      await page.locator('.memo button[type="submit"]').click();
      await page.locator(".memo-item").first().waitFor();
      await shot("04-saved-memo");

      // A scene without positions keeps the timeline open.
      await page.locator('.candidate[data-lane="bot"][data-slot="1"] select').selectOption("Karma");
      await page.locator('.event[data-time="240"]').click();
      await shot("05-no-position-scene");

      // The folded details: 95% intervals and the 15:00 values of every lane at once.
      await page.locator(".details-toggle").click();
      await page.locator(".lead-row-detail").first().waitFor();
      await shot("06-details-open");
    });
  }
}
