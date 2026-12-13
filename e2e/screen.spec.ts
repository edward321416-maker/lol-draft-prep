import { expect, test, type Page } from "@playwright/test";

// What every screen must keep, in both languages and at the four widths people use (1440, 1280, 820, 390):
//  - nothing scrolls sideways,
//  - every piece of text is at least 12px and has at least 4.5:1 contrast against what is behind it,
//  - the lane columns share their rows, the board shows both teams and the centre the way the width allows.
const sizes = [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 820, height: 1000 },
  { width: 390, height: 844 },
];
const locales = ["en", "ko"] as const;
type Locale = (typeof locales)[number];
type Size = (typeof sizes)[number];

async function open(page: Page, locale: Locale, size: Size) {
  await page.setViewportSize(size);
  await page.goto("/");
  await page.locator(".lane-column").first().waitFor();
  // The language is remembered by the browser, so switch only when the page came up in the other one.
  if ((await page.locator("html").getAttribute("lang")) !== locale) await page.locator(".locale-switch").click();
  await expect(page.locator("html")).toHaveAttribute("lang", locale);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    locale === "ko" ? "상대 정글러는 어느 라인에 자주 왔나?" : "Which lane does their jungler visit most?",
  );
}

const toBoard = async (page: Page) => {
  await page.locator('.lane-column[data-lane="bot"] .primary').click();
  await page.getByTestId("board").waitFor();
};
const toScene = async (page: Page) => {
  await toBoard(page);
  await page.locator('.tile[data-champion="Lulu"]').click();
  await page.getByTestId("open-scene").click();
  await page.getByTestId("scene-screen").waitFor();
  await page.locator('.event[data-time="258"]').click();
};

interface TextRun {
  text: string;
  fontSize: number;
  contrast: number;
}

/** Every visible text run with its font size and the contrast between its colour and the background behind it. */
async function measureText(page: Page): Promise<TextRun[]> {
  return page.evaluate(() => {
    type Rgba = [number, number, number, number];
    const parse = (value: string): Rgba => {
      const m = value.match(/rgba?\(([^)]+)\)/);
      if (!m) return [0, 0, 0, 0];
      const [r = 0, g = 0, b = 0, a = 1] = m[1]!.split(/[ ,/]+/).filter(Boolean).map(Number);
      return [r, g, b, a];
    };
    const over = (top: Rgba, below: Rgba): Rgba => {
      const a = top[3] + below[3] * (1 - top[3]);
      if (a === 0) return [0, 0, 0, 0];
      const mix = (i: 0 | 1 | 2) => (top[i] * top[3] + below[i] * below[3] * (1 - top[3])) / a;
      return [mix(0), mix(1), mix(2), a];
    };
    const luminance = ([r, g, b]: Rgba) => {
      const f = (v: number) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const background = (element: Element): Rgba => {
      const layers: Rgba[] = [];
      for (let node: Element | null = element; node; node = node.parentElement) layers.push(parse(getComputedStyle(node).backgroundColor));
      let result: Rgba = [12, 20, 30, 1];
      for (const layer of layers.reverse()) result = over(layer, result);
      return result;
    };
    const found: { text: string; fontSize: number; contrast: number }[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent?.trim() ?? "";
      const element = node.parentElement;
      if (!text || !element) continue;
      if (element.closest("svg, option, script, style, [aria-hidden='true'], :disabled, .visually-hidden")) continue;
      const style = getComputedStyle(element);
      const box = element.getBoundingClientRect();
      if (style.visibility === "hidden" || style.display === "none" || box.width === 0 || box.height === 0) continue;
      const back = background(element);
      const fore = over(parse(style.color), back);
      const a = luminance(fore);
      const b = luminance(back);
      const contrast = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      found.push({ text: text.slice(0, 48), fontSize: parseFloat(style.fontSize), contrast: Math.round(contrast * 100) / 100 });
    }
    return found;
  });
}

for (const locale of locales) {
  for (const size of sizes) {
    const tag = `${locale} ${size.width}x${size.height}`;

    test(`no sideways scrolling and legible text on every screen, ${tag}`, async ({ page }) => {
      await open(page, locale, size);
      const check = async (name: string) => {
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, `${tag} ${name}: horizontal overflow`).toBeLessThanOrEqual(0);
        const text = await measureText(page);
        expect(text.length, `${tag} ${name}: text was measured`).toBeGreaterThan(40);
        expect(text.filter((run) => run.fontSize < 12), `${tag} ${name}: text under 12px`).toEqual([]);
        expect(text.filter((run) => run.contrast < 4.5), `${tag} ${name}: text under 4.5:1 contrast`).toEqual([]);
      };

      await check("lane compare");
      await page.locator(".details-toggle").click();
      await check("lane compare, details open");
      await page.locator(".details-toggle").click();

      await toBoard(page);
      await check("board");
      await page.locator('.tile[data-champion="Lulu"]').click();
      await page.locator('.chooser .check input[type="checkbox"]').check();
      await check("board, League reference and excluded champions");
      await page.locator('.chooser .seg [data-mode="banOurs"]').click();
      await page.locator('.tile[data-champion="Ahri"]').click();
      await page.locator('.tile[data-champion="Azir"]').click();
      await page.locator('.chooser .seg [data-mode="pick"]').click();
      await page.locator('.cand-card[data-slot="1"]').click();
      await page.getByTestId("confirm-pick").click();
      await check("board, a pick and bans");

      await page.getByTestId("open-scene").click();
      await page.locator(".event").first().waitFor();
      await page.locator('.cand-card, .candidate-chip').first().waitFor().catch(() => undefined);
      await check("match scene");
      await page.locator("#memo-text").fill("note");
      await page.locator(".memo button").click();
      await check("match scene, memo saved");
    });
  }

  test(`the League reference scene is legible with the map and its portraits, ${locale}`, async ({ page }) => {
    for (const size of sizes) {
      await open(page, locale, size);
      await toScene(page);
      await expect(page.getByTestId("match-map")).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${locale} ${size.width}: horizontal overflow`).toBeLessThanOrEqual(0);
      const text = await measureText(page);
      expect(text.filter((run) => run.fontSize < 12), `${locale} ${size.width}: text under 12px`).toEqual([]);
      expect(text.filter((run) => run.contrast < 4.5), `${locale} ${size.width}: text under 4.5:1`).toEqual([]);
      // Every portrait stays inside the map.
      const outside = await page.evaluate(() => {
        const map = document.querySelector('[data-testid="match-map"]')!.getBoundingClientRect();
        return [...document.querySelectorAll<HTMLElement>('[data-testid="match-map"] .marker .face')]
          .map((face) => face.getBoundingClientRect())
          .filter((box) => box.left < map.left - 1 || box.right > map.right + 1 || box.top < map.top - 1 || box.bottom > map.bottom + 1).length;
      });
      expect(outside, `${locale} ${size.width}: portraits outside the map`).toBe(0);
    }
  });

  for (const size of sizes.slice(0, 2)) {
    test(`lane columns share their rows, ${locale} ${size.width}x${size.height}`, async ({ page }) => {
      await open(page, locale, size);
      for (const state of ["collapsed", "details open"]) {
        if (state === "details open") await page.locator(".details-toggle").click();
        const rows = [".lane-head", ".lane-actions", ".usual", ".lane-pressure", '.candidate[data-slot="0"]', '.candidate[data-slot="1"]', ".lane-leads", ".edge"];
        // The hold control (bot) and the caption (top, mid) share one row; they are centred in it.
        const centres = await page.locator(".lane-column").evaluateAll((columns) =>
          columns.map((column) => {
            const box = column.querySelector(".hold, .compare-caption")!.getBoundingClientRect();
            return Math.round(box.top + box.height / 2);
          }),
        );
        expect(new Set(centres).size, `hold row (${state}) is centred at one height: ${centres}`).toBe(1);
        for (const row of rows) {
          const boxes = await page.locator(".lane-column").evaluateAll(
            (columns, selector) =>
              columns.map((column) => {
                const box = column.querySelector(selector)!.getBoundingClientRect();
                return { top: Math.round(box.top), height: Math.round(box.height) };
              }),
            row,
          );
          expect(boxes).toHaveLength(3);
          expect(new Set(boxes.map((box) => box.top)).size, `${row} (${state}) starts at the same height: ${JSON.stringify(boxes)}`).toBe(1);
          if (row.startsWith(".candidate") || row === ".lane-leads" || row === ".edge" || row === ".lane-actions") {
            expect(new Set(boxes.map((box) => box.height)).size, `${row} (${state}) has one height`).toBe(1);
          }
        }
      }
    });
  }

  test(`the board arranges its three parts for the width, ${locale}`, async ({ page }) => {
    const box = (selector: string) => page.locator(selector).first().evaluate((node) => {
      const r = node.getBoundingClientRect();
      return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom) };
    });
    // 1440 and 1280: both teams and the centre side by side, all at once.
    for (const size of sizes.slice(0, 2)) {
      await open(page, locale, size);
      await toBoard(page);
      const [left, centre, right] = [await box(".team.ours"), await box(".board-center"), await box(".team.theirs")];
      expect(left.right, `${size.width}: ours left of the centre`).toBeLessThanOrEqual(centre.left);
      expect(centre.right, `${size.width}: centre left of theirs`).toBeLessThanOrEqual(right.left);
      expect(Math.abs(left.top - centre.top), `${size.width}: one row`).toBeLessThanOrEqual(2);
      expect(right.right).toBeLessThanOrEqual(size.width);
    }
    // 820: the candidates first, then the two teams side by side.
    await open(page, locale, sizes[2]!);
    await toBoard(page);
    const [ours, centre, theirs] = [await box(".team.ours"), await box(".board-center"), await box(".team.theirs")];
    expect(centre.bottom, "820: the centre comes before the teams").toBeLessThanOrEqual(ours.top);
    expect(ours.right).toBeLessThanOrEqual(theirs.left);
    expect(Math.abs(ours.top - theirs.top)).toBeLessThanOrEqual(2);
    // 390: one column, one task after the other.
    await open(page, locale, sizes[3]!);
    await toBoard(page);
    const [phoneCentre, phoneOurs, phoneTheirs] = [await box(".board-center"), await box(".team.ours"), await box(".team.theirs")];
    expect(new Set([phoneCentre.left, phoneOurs.left, phoneTheirs.left]).size).toBe(1);
    expect(phoneCentre.bottom).toBeLessThanOrEqual(phoneOurs.top);
    expect(phoneOurs.bottom).toBeLessThanOrEqual(phoneTheirs.top);
  });
}

test("the lane columns stack on a phone: the way into the board first, then both candidates and the gold lead of each lane, in order", async ({ page }) => {
  await open(page, "en", sizes[3]!);
  const lefts = await page.locator(".lane-column").evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().left)));
  const tops = await page.locator(".lane-column").evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().top)));
  expect(new Set(lefts).size).toBe(1);
  expect(tops[0]!).toBeLessThan(tops[1]!);
  expect(tops[1]!).toBeLessThan(tops[2]!);
  const order = await page
    .locator(".lane-column")
    .nth(0)
    .evaluate((column) => ["lane-actions", "candidate", "lane-leads", "edge"].map((name) => column.querySelector(`.${name}`)!.getBoundingClientRect().top));
  for (let i = 1; i < order.length; i += 1) expect(order[i - 1]!).toBeLessThan(order[i]!);
});
