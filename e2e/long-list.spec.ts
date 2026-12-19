import { expect, test, type Page } from "@playwright/test";
import { seenProblems } from "./support";

// A game with many scenes. The demo data has at most four scenes in a lane, so this spec runs against the same app served with one
// virtual game given eleven (e2e/fixtures/long-games.ts, vite.longlist.config.ts): the League reference game of Ezreal + Lulu in the
// bot lane has the scenes at 3:05, 3:25, 3:42 and 4:18 as always and seven more after them.
//
// What must hold: the list of scenes ends on the first screen and scrolls inside itself; the scene that is open is always seen in it,
// whichever way it was chosen (the step buttons, the first-involvement button, the rail, a row); the page is never scrolled and the
// focus is never moved by the app. "Seen" is not read from the boxes alone: a row scrolled out of its list is reported as cut by it.
const sizes = [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
];

async function openScene(page: Page, locale: "en" | "ko", size: { width: number; height: number }) {
  await page.setViewportSize(size);
  await page.goto("/");
  await page.locator(".lane-column").first().waitFor();
  if ((await page.locator("html").getAttribute("lang")) !== locale) await page.locator(".locale-switch").click();
  await page.locator('.lane-column[data-lane="bot"] .lane-actions .primary').click();
  await page.locator('.tile[data-champion="Lulu"]').click();
  await page.getByTestId("open-scene").click();
  await page.getByTestId("moment").waitFor();
}

for (const locale of ["ko", "en"] as const) {
  for (const size of sizes) {
    const tag = `${locale} ${size.width}x${size.height}`;

    test(`a long list of scenes ends on the first screen and keeps the open scene in view inside itself, ${tag}`, async ({ page }) => {
      await openScene(page, locale, size);
      const rows = page.locator(".event");
      const list = page.locator(".event-list");
      await expect(rows, "the game has eleven scenes").toHaveCount(11);
      const scene = () => page.locator('.event[aria-pressed="true"]');
      const index = async () => rows.evaluateAll((nodes) => nodes.findIndex((node) => node.getAttribute("aria-pressed") === "true"));
      const scrolled = () => list.evaluate((node) => Math.round(node.scrollTop));
      const seenScene = async (label: string) => expect(await seenProblems(scene(), { innerScroll: true }), `${tag} ${label}: the open scene is not seen`).toEqual([]);

      // The list is cut to the screen: it ends in view and has a scrollbar of its own.
      expect(await seenProblems(list), `${tag}: the list ends on the first screen`).toEqual([]);
      const room = await list.evaluate((node) => ({ shown: node.clientHeight, whole: node.scrollHeight }));
      expect(room.whole, `${tag}: the list is longer than what it shows`).toBeGreaterThan(room.shown + 40);
      expect(room.shown, `${tag}: it still shows at least four rows`).toBeGreaterThanOrEqual(4 * 54);
      // The map, the rail and the controls beside it are still whole.
      for (const [label, target] of [["the map", page.locator(".map")], ["the step buttons", page.locator(".rail-controls")], ["the moment card", page.getByTestId("moment")]] as const) {
        expect(await seenProblems(target), `${tag}: ${label}`).toEqual([]);
      }

      // Forward, scene by scene, to the last one: each step leaves the open scene seen, and the list moves, not the page.
      await page.getByTestId("go-first").click();
      expect(await index(), "the first involvement is the third scene").toBe(2);
      await seenScene("first involvement");
      const stepped: number[] = [];
      for (let step = 0; step < 8; step += 1) {
        await page.getByTestId("next-observation").click();
        await seenScene(`step ${step + 1} forward (scene ${(await index()) + 1})`);
        stepped.push(await scrolled());
        await expect(page.getByTestId("next-observation"), `${tag}: the app moved the focus`).toBeFocused();
        expect(await page.evaluate(() => window.scrollY), `${tag}: the page was scrolled`).toBe(0);
      }
      expect(await index(), "the last scene is open").toBe(10);
      expect(stepped[stepped.length - 1]!, `${tag}: the list followed the open scene down`).toBeGreaterThan(0);

      // A helper that could be fooled would call the first row seen now: it is scrolled out of its list, which must be reported.
      const hidden = await seenProblems(rows.first(), { innerScroll: true });
      expect(hidden.length, `${tag}: a row scrolled out of the list is reported`).toBeGreaterThan(0);
      expect(hidden.join(" "), `${tag}: and said to be cut by the list`).toMatch(/cut by div\.event-list/);

      // The rail: its stops reach any scene, and the list follows both ways.
      await page.locator(".rail-stops .stop").nth(3).click();
      expect(await index(), "the rail opened the fourth scene").toBe(3);
      await seenScene("the fourth scene from the rail");
      await page.locator(".rail-stops .stop").nth(10).click();
      expect(await index()).toBe(10);
      await seenScene("the last scene from the rail");
      await page.locator(".rail-stops .stop").nth(0).click();
      expect(await index()).toBe(0);
      await seenScene("the first scene from the rail");
      expect(await scrolled(), `${tag}: the list is back at its top`).toBe(0);

      // Backwards with the step button, from the last scene to the first.
      await page.getByTestId("go-first").click();
      await page.getByTestId("next-observation").click();
      await page.locator(".rail-stops .stop").nth(10).click();
      for (let step = 0; step < 10; step += 1) {
        await page.getByTestId("prev-observation").click();
        await seenScene(`step ${step + 1} back (scene ${(await index()) + 1})`);
        await expect(page.getByTestId("prev-observation"), `${tag}: the app moved the focus`).toBeFocused();
      }
      expect(await index(), "back at the first scene").toBe(0);
      expect(await page.evaluate(() => window.scrollY), `${tag}: the page was scrolled`).toBe(0);

      // A row clicked in the list, one that is only half in view: it is brought wholly into view.
      await rows.nth(0).click();
      const edge = await list.evaluate((node) => node.getBoundingClientRect().bottom);
      const half = await rows.evaluateAll((nodes, edge) => nodes.findIndex((node) => {
        const rect = node.getBoundingClientRect();
        return rect.top < edge && rect.bottom > edge;
      }), edge);
      expect(half, `${tag}: a row that crosses the list edge`).toBeGreaterThan(0);
      const target = (await rows.nth(half).boundingBox())!;
      await page.mouse.click(target.x + target.width / 2, (target.y + edge) / 2);
      expect(await index()).toBe(half);
      await seenScene(`the partly visible row (scene ${half + 1})`);
      expect(await page.evaluate(() => window.scrollY), `${tag}: the page was scrolled`).toBe(0);
    });
  }
}
