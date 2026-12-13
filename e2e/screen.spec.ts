import { expect, test, type Page } from "@playwright/test";

// What the first screen must keep, in both languages and at the three widths people use:
//  - the lane columns share their rows (usual pick, pressure, candidate A, candidate B, gold lead, edge line line up),
//  - nothing scrolls sideways,
//  - every piece of text is at least 12px and has at least 4.5:1 contrast against what is behind it.
const sizes = [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 390, height: 844 },
];
const locales = ["en", "ko"] as const;

async function open(page: Page, locale: (typeof locales)[number], size: (typeof sizes)[number]) {
  await page.setViewportSize(size);
  await page.goto("/");
  await page.locator(".lane-column").first().waitFor();
  if (locale === "ko") {
    await page.getByRole("button", { name: /Language/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("라인 스카우팅");
  }
}

interface TextProblem {
  text: string;
  fontSize: number;
  contrast: number;
}

/** Every visible text run with its font size and the contrast between its colour and the background behind it. */
async function measureText(page: Page): Promise<TextProblem[]> {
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
      for (let node: Element | null = element; node; node = node.parentElement) {
        layers.push(parse(getComputedStyle(node).backgroundColor));
      }
      let result: Rgba = [255, 255, 255, 1];
      for (const layer of layers.reverse()) result = over(layer, result);
      return result;
    };
    const found: { text: string; fontSize: number; contrast: number }[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent?.trim() ?? "";
      const element = node.parentElement;
      if (!text || !element) continue;
      if (element.closest("svg, option, script, style, [aria-hidden='true'], :disabled")) continue;
      const style = getComputedStyle(element);
      const box = element.getBoundingClientRect();
      if (style.visibility === "hidden" || style.display === "none" || box.width === 0 || box.height === 0) continue;
      const color = parse(style.color);
      const back = background(element);
      const fore = over(color, back);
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

    test(`no sideways scrolling and legible text, ${tag}`, async ({ page }) => {
      await open(page, locale, size);
      const checks: [string, () => Promise<void>][] = [
        ["first view", async () => {}],
        ["details open", async () => void (await page.locator(".details-toggle").click())],
        [
          "League reference",
          async () => {
            await page.locator('.candidate[data-lane="bot"][data-slot="1"] select').selectOption("Lulu");
            await page.getByTestId("league-reference").waitFor();
          },
        ],
      ];
      for (const [name, step] of checks) {
        await step();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, `${tag} ${name}: horizontal overflow`).toBeLessThanOrEqual(0);
        const text = await measureText(page);
        expect(text.length).toBeGreaterThan(100);
        const small = text.filter((run) => run.fontSize < 12);
        const faint = text.filter((run) => run.contrast < 4.5);
        expect(small, `${tag} ${name}: text under 12px`).toEqual([]);
        expect(faint, `${tag} ${name}: text under 4.5:1 contrast`).toEqual([]);
      }
    });
  }

  for (const size of sizes.slice(0, 2)) {
    test(`lane columns share their rows, ${locale} ${size.width}x${size.height}`, async ({ page }) => {
      await open(page, locale, size);
      for (const state of ["collapsed", "details open"]) {
        if (state === "details open") await page.locator(".details-toggle").click();
        const rows = [
          ".lane-column-head",
          ".scope",
          ".lane-pressure",
          '.candidate[data-slot="0"]',
          '.candidate[data-slot="1"]',
          ".lane-leads",
          ".edge",
        ];
        // The hold control (bot) and the caption (top, mid) share one row; they are centred in it.
        const centres = await page
          .locator(".lane-column")
          .evaluateAll((columns) =>
            columns.map((column) => {
              const box = column.querySelector(".hold, .compare-caption")!.getBoundingClientRect();
              return Math.round(box.top + box.height / 2);
            }),
          );
        expect(new Set(centres).size, `hold row (${state}) is centred at one height: ${centres}`).toBe(1);
        for (const row of rows) {
          const boxes = await page
            .locator(".lane-column")
            .evaluateAll((columns, selector) => columns.map((column) => {
              const box = column.querySelector(selector)!.getBoundingClientRect();
              return { top: Math.round(box.top), height: Math.round(box.height) };
            }), row);
          expect(boxes).toHaveLength(3);
          const tops = new Set(boxes.map((box) => box.top));
          expect(tops.size, `${row} (${state}) starts at the same height in all three columns: ${JSON.stringify(boxes)}`).toBe(1);
          if (row.startsWith(".candidate") || row === ".lane-leads" || row === ".edge") {
            expect(new Set(boxes.map((box) => box.height)).size, `${row} (${state}) has one height`).toBe(1);
          }
        }
      }
    });
  }
}

test("the columns stack on a phone and keep both candidates and the gold lead of each lane in order", async ({ page }) => {
  await open(page, "en", sizes[2]!);
  const lefts = await page.locator(".lane-column").evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().left)));
  const tops = await page.locator(".lane-column").evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().top)));
  expect(new Set(lefts).size).toBe(1);
  expect(tops[0]!).toBeLessThan(tops[1]!);
  expect(tops[1]!).toBeLessThan(tops[2]!);
  const order = await page
    .locator(".lane-column")
    .nth(0)
    .evaluate((column) =>
      ["candidate", "lane-leads", "edge"].map((name) => column.querySelector(`.${name}`)!.getBoundingClientRect().top),
    );
  expect(order[0]!).toBeLessThan(order[1]!);
  expect(order[1]!).toBeLessThan(order[2]!);
});
