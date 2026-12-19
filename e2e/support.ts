import { expect, type FrameLocator, type Locator, type Page } from "@playwright/test";

/** Something a test can look for elements in: the page itself, or the frame the demo runs in. */
export type Scope = Page | FrameLocator;

/** Fills the board the way a coach would in a few minutes: four of our slots, bans on both sides, the support under review. */
export async function prepareBoard(page: Page) {
  const slotRow = (position: string) => page.locator(`.pick-row[data-side="ours"][data-position="${position}"] .pick-main`);
  const tile = (champion: string) => page.locator(`.tile[data-champion="${champion}"]`);
  const confirm = page.getByTestId("confirm-pick");
  const chooseIfOpen = async (champion: string) => {
    if ((await tile(champion).getAttribute("data-selectable")) === "true") await tile(champion).click();
  };

  await page.locator('.lane-column[data-lane="top"] .primary').click();
  await page.getByTestId("board").waitFor();
  await confirm.click(); // Renekton, candidate A of the top lane
  await slotRow("jungle").click();
  await tile("Maokai").click();
  await confirm.click();
  await slotRow("mid").click();
  await confirm.click(); // Ahri
  await slotRow("adc").click();
  await chooseIfOpen("Ezreal");
  await confirm.click();
  for (const [mode, champions] of [
    ["banOurs", ["Syndra", "Azir"]],
    ["banTheirs", ["Orianna", "Thresh"]],
  ] as const) {
    await page.locator(`.chooser .seg [data-mode="${mode}"]`).click();
    for (const champion of champions) await tile(champion).click();
  }
  await page.locator('.chooser .seg [data-mode="pick"]').click();
  await slotRow("support").click();
  await tile("Lulu").click();
}

/**
 * The path a coach takes in the offline demo, written once for the file and for the restricted frame: change candidate B on
 * the lane compare, open the board, put a ban and a pick on it, open the League reference scene at 4:18, save a memo, change
 * the window, the candidate and the screen, reopen the memo, and go back to the board. It ends on the board with the
 * memo saved and the pick and ban still in place. `ko` runs it in Korean.
 */
export async function walkDemo(scope: Scope, locale: "en" | "ko", memoText: string, savedMessage: string | RegExp) {
  const text = {
    en: { save: "Save memo", boardTitle: "Who fills the Support slot?", sceneTitle: "When the jungler joined the Bot lane" },
    ko: { save: "메모 저장", boardTitle: "서포터 자리는 누가 맡을까?", sceneTitle: "바텀에서 정글러가 합류한 순간" },
  }[locale];
  const tab = (id: "lanes" | "board" | "scene") => scope.locator(`.screen-nav .tab[data-screen="${id}"]`);
  const tenMinutes = scope.locator(".window-field .chip").nth(0);
  const eightMinutes = scope.locator(".window-field .chip").nth(1);
  const botB = scope.locator('.candidate[data-lane="bot"][data-slot="1"] select');

  // 1. Candidate B of the bot lane becomes Lulu, whom the opponent never faced.
  await botB.selectOption("Lulu");
  await expect(botB).toHaveValue("Lulu");
  await expect(tenMinutes).toHaveAttribute("aria-pressed", "true");

  // 2. Open the board from the bot column: the lane and its two candidates come along. Ban one champion, confirm Lulu.
  await scope.locator('.lane-column[data-lane="bot"] .primary').click();
  await expect(scope.getByRole("heading", { level: 1 })).toHaveText(text.boardTitle);
  await expect(scope.locator('.cand-card[data-slot="1"]')).toContainText(locale === "ko" ? "룰루" : "Lulu");
  await expect(scope.getByTestId("board-summary")).toHaveAttribute("data-scope", "league");
  await scope.locator('.chooser .seg [data-mode="banOurs"]').click();
  await scope.locator('.tile[data-champion="Syndra"]').click();
  await scope.locator('.chooser .seg [data-mode="pick"]').click();
  await scope.getByTestId("confirm-pick").click();
  await expect(scope.locator('.pick-row[data-side="ours"][data-position="support"]')).toHaveAttribute("data-status", "confirmed");
  await expect(scope.getByTestId("bans-ours").locator(".ban-slot.filled")).toHaveCount(1);

  // 3. Open the League reference scene at 4:18 and save the memo with an explicit button.
  await scope.getByTestId("open-scene").click();
  await expect(scope.getByRole("heading", { level: 1 })).toHaveText(text.sceneTitle);
  await expect(scope.getByTestId("league-reference")).toBeVisible();
  await scope.locator('.event[data-time="258"]').click();
  await expect(scope.locator(".map-clock")).toHaveText("4:18");
  await scope.locator("#memo-text").fill(memoText);
  await scope.locator(".memo button").click();
  await expect(scope.locator(".memo .saved")).toHaveText(savedMessage);
  const memo = scope.locator(".memo-item").first();
  await expect(memo).toContainText(memoText);
  await expect(memo.locator(".tag.ref")).toBeVisible();
  await expect(scope.locator("#memo-text")).toHaveValue("");

  // 4. The window goes 10 -> 8 minutes, the candidate and the screen change; reopening the memo brings the evidence back.
  await tab("lanes").click();
  await eightMinutes.click();
  await expect(eightMinutes).toHaveAttribute("aria-pressed", "true");
  await botB.selectOption("Karma");
  await tab("scene").click();
  await expect(scope.locator(".memo-item").first()).toBeVisible();
  await scope.locator(".memo-item .memo-actions button:not(.quiet)").first().click();
  await expect(tenMinutes).toHaveAttribute("aria-pressed", "true");
  await expect(eightMinutes).toHaveAttribute("aria-pressed", "false");
  await expect(scope.getByTestId("league-reference")).toBeVisible();
  await expect(scope.locator(".map-clock")).toHaveText("4:18");
  await expect(scope.locator(".case-select option:checked")).toContainText(locale === "ko" ? "리그 참고" : "League reference");

  // 5. Back to the board: the candidate, the confirmed pick and the ban are as they were left.
  // ("back" leads where the scene was opened from: here the lane compare, so the board is reached by its tab.)
  await expect(scope.getByTestId("scene-back")).toBeVisible();
  await tab("board").click();
  await expect(scope.getByRole("heading", { level: 1 })).toHaveText(text.boardTitle);
  await expect(scope.locator('.pick-row[data-side="ours"][data-position="support"]')).toHaveAttribute("data-status", "confirmed");
  await expect(scope.getByTestId("bans-ours").locator(".ban-slot.filled")).toHaveCount(1);

  // 6. The pro-order practice needs no storage and no network: a turn is played, the free review is back as it was, and the
  // scene shows its moment card with the distance from the first involvement.
  await scope.getByTestId("mode-pro").click();
  await scope.getByTestId("pro-board").waitFor();
  await scope.locator('.pro-chooser .tile[data-champion="Ahri"]').click();
  await scope.getByTestId("pro-confirm").click();
  await expect(scope.getByTestId("pro-board")).toHaveAttribute("data-played", "1");
  await scope.getByTestId("mode-free").click();
  await expect(scope.locator('.pick-row[data-side="ours"][data-position="support"]')).toHaveAttribute("data-status", "confirmed");
  await tab("scene").click();
  await expect(scope.getByTestId("moment")).toBeVisible();
  await expect(scope.getByTestId("scene-delta")).toHaveAttribute("data-relation", /before|at|after/);
}

/** The champions each team puts in the pro-order practice, in the order each team makes them, and the ten bans. */
export interface ProPlan {
  ours: [string, "top" | "jungle" | "mid" | "adc" | "support" | null][];
  theirs: [string, "top" | "jungle" | "mid" | "adc" | "support" | null][];
  bans: string[];
}

/** Ezreal + Lulu meet Lucian + Pyke in the bot lane, Renekton meets Gnar in the top lane, Ahri meets Taliyah in the mid lane. */
export const PRO_PLAN: ProPlan = {
  ours: [["Renekton", "top"], ["Ezreal", "adc"], ["Lulu", "support"], ["Ahri", "mid"], ["Maokai", "jungle"]],
  theirs: [["Gnar", "top"], ["Lucian", "adc"], ["Pyke", "support"], ["Taliyah", "mid"], ["Vi", "jungle"]],
  bans: ["Aatrox", "Azir", "Braum", "Camille", "Fiora", "Hecarim", "Jayce", "Jinx", "Kai'Sa", "Karma"],
};

/** Where a plan stands: how many picks of each team and how many bans were played, and how many turns in all. */
export interface ProCursor {
  ours: number;
  theirs: number;
  ban: number;
  played: number;
}

export const newCursor = (): ProCursor => ({ ours: 0, theirs: 0, ban: 0, played: 0 });

/** Opens the board in the pro-order practice, in `locale`, with our side and draft order set when they are given. */
export async function openPro(page: Page, locale: "en" | "ko", setup: { side?: "blue" | "red"; order?: "first" | "second" } = {}) {
  await page.goto("/");
  await page.locator(".lane-column").first().waitFor();
  if ((await page.locator("html").getAttribute("lang")) !== locale) await page.locator(".locale-switch").click();
  await expect(page.locator("html")).toHaveAttribute("lang", locale);
  await page.locator('.screen-nav .tab[data-screen="board"]').click();
  await page.getByTestId("mode-pro").click();
  await page.getByTestId("pro-board").waitFor();
  if (setup.side) await page.getByTestId(`side-${setup.side}`).click();
  if (setup.order) await page.getByTestId(`order-${setup.order}`).click();
}

/** Plays one turn through the screen: preview the champion, give a pick its lane, confirm. */
export async function playProTurn(page: Page, champion: string, lane: ProPlan["ours"][number][1] | "skip" = "skip") {
  const before = Number(await page.getByTestId("pro-board").getAttribute("data-played"));
  const wanted = page.locator(`.pro-chooser .tile[data-champion="${champion}"]`);
  if ((await wanted.getAttribute("data-status")) !== "previewing") await wanted.click();
  if (lane !== "skip") await page.locator(`.pro-lane-choice [data-position="${lane ?? "none"}"]`).click();
  await page.getByTestId("pro-confirm").click();
  await expect(page.getByTestId("pro-board")).toHaveAttribute("data-played", String(before + 1));
}

/** Plays the plan from where the cursor stands up to `to` turns played, by whoever the screen says is to act. */
export async function playPro(page: Page, cursor: ProCursor, to: number, plan: ProPlan = PRO_PLAN) {
  while (cursor.played < to) {
    const now = page.getByTestId("pro-now");
    const team = (await now.getAttribute("data-team")) as "ours" | "theirs";
    const kind = await now.getAttribute("data-kind");
    if (kind === "pick") {
      const [champion, lane] = plan[team][cursor[team]++]!;
      await playProTurn(page, champion, lane);
    } else {
      await playProTurn(page, plan.bans[cursor.ban++]!);
    }
    cursor.played += 1;
  }
}

export interface TextRun {
  text: string;
  fontSize: number;
  contrast: number;
}

/** Every visible text run with its font size and the contrast between its colour and the background behind it. */
export async function measureText(page: Page): Promise<TextRun[]> {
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

/**
 * What is wrong with how `locator` sits on the screen right now, as a person who has not scrolled would see it; an empty list
 * means the whole element is seen. It is not enough that the box lies inside the window: every ancestor that clips its content
 * (overflow hidden, clip, auto or scroll) must hold the whole box too, and at the corners and the middle of the box the element
 * itself, not something drawn over it, must be the thing on top. Nothing is scrolled to make it pass; a scrolled page or a
 * scrolled ancestor is reported, because the first screen is the screen before any scrolling; `innerScroll` lets a box that scrolls
 * inside itself (the list of scenes) be scrolled, still requiring the element to lie whole inside what that box shows.
 */
export async function seenProblems(locator: Locator, options: { innerScroll?: boolean; practiceRowTop?: number } = {}): Promise<string[]> {
  return locator.evaluate((root, options) => {
    const inspect = (element: Element) => {
      const problems: string[] = [];
      const tolerance = 0.5;
      const describe = (node: Element | null) => (node ? `${node.tagName.toLowerCase()}${node.className && typeof node.className === "string" ? "." + node.className.trim().split(/\s+/).join(".") : ""}` : "nothing");
      const box = element.getBoundingClientRect();
      const width = document.documentElement.clientWidth;
      const height = document.documentElement.clientHeight;
      if (box.width === 0 || box.height === 0) problems.push("it has no size");
      if (box.top < 0 || box.left < 0 || box.right > width || box.bottom > height) {
        problems.push(`outside the window: ${box.left.toFixed(1)},${box.top.toFixed(1)} to ${box.right.toFixed(1)},${box.bottom.toFixed(1)} in ${width}x${height}`);
      }
      if (window.scrollY !== 0 || window.scrollX !== 0) problems.push(`the page is scrolled to ${window.scrollX},${window.scrollY}`);
      for (let node = element.parentElement; node && node !== document.documentElement; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (style.overflowX === "visible" && style.overflowY === "visible") continue;
        const outer = node.getBoundingClientRect();
        const inner = { left: outer.left + node.clientLeft, top: outer.top + node.clientTop, right: outer.left + node.clientLeft + node.clientWidth, bottom: outer.top + node.clientTop + node.clientHeight };
        if (box.left < inner.left - tolerance || box.top < inner.top - tolerance || box.right > inner.right + tolerance || box.bottom > inner.bottom + tolerance) {
          problems.push(`cut by ${describe(node)}: its box ends at ${inner.bottom.toFixed(1)}, this one at ${box.bottom.toFixed(1)}`);
        }
        if (!(options.innerScroll && node.classList.contains("event-list")) && (node.scrollTop !== 0 || node.scrollLeft !== 0)) problems.push(`${describe(node)} is scrolled`);
      }
      const inset = Math.max(1, Math.min(6, box.width / 4, box.height / 4));
      const points: [number, number][] = [
        [box.left + inset, box.top + inset],
        [box.right - inset, box.top + inset],
        [box.left + inset, box.bottom - inset],
        [box.right - inset, box.bottom - inset],
        [(box.left + box.right) / 2, (box.top + box.bottom) / 2],
      ];
      for (const [x, y] of points) {
        if (x < 0 || y < 0 || x >= width || y >= height) {
          problems.push(`no point to look at: ${x.toFixed(0)},${y.toFixed(0)} is off the screen`);
          continue;
        }
        const top = document.elementFromPoint(x, y);
        if (!top || !element.contains(top)) problems.push(`covered at ${x.toFixed(0)},${y.toFixed(0)} by ${describe(top)}`);
      }
      return problems;
    };
    if (options.practiceRowTop === undefined) return inspect(root);

    // Measure the controls and the entire first row in one layout, before any click can scroll them into view.
    const issues: string[] = [];
    const check = (parent: Element, selector: string) => {
      const item = parent.querySelector(selector);
      if (!item) issues.push(`Missing ${selector}`);
      else issues.push(...inspect(item).map((problem) => `${selector}: ${problem}`));
    };
    for (const selector of [
      ".pro-now", ".now-turn", ".now-act", ".strip-cell[data-state=current]", ".pro-preview",
      "[data-testid=pro-confirm]", "[data-testid=pro-undo]", "[data-testid=pro-note]",
      "#chooser-search", ".pro-chooser .tabs", ".pro-lane-choice",
      root.querySelector(".pro-now[data-kind=pick]") ? ".pro-lane-choice .seg" : "[data-testid=pro-lane-none]",
    ]) check(root, selector);
    const tiles = Array.from(root.querySelectorAll(".pro-chooser .tile"));
    const top = tiles[0]?.getBoundingClientRect().top;
    if (top === undefined) return [...issues, "no champions"];
    if (Math.abs(top - options.practiceRowTop) > 1) issues.push(`First row moved from ${options.practiceRowTop} to ${top}`);
    const row = tiles.filter((tile) => Math.abs(tile.getBoundingClientRect().top - top) < 2);
    if (row.length < 3) issues.push("Fewer than three champions in the first row");
    for (const tile of row) {
      issues.push(...inspect(tile).map((problem) => `${tile.getAttribute("data-champion")}: ${problem}`));
      check(tile, ".face");
      check(tile, ".tile-name");
    }
    return issues;
  }, options);
}

/** Play from an empty practice board. Check all 20 turns, both before selection and with the full catalog and preview. */
export async function practiceFirstScreen(page: Page) {
  const board = page.getByTestId("pro-board");
  const search = board.getByRole("searchbox");
  const confirm = board.getByTestId("pro-confirm");
  const cursor = newCursor();
  const practiceRowTop = await board.locator(".tile").first().evaluate((tile) => tile.getBoundingClientRect().top);
  const check = async (stage: string) => expect(await seenProblems(board, { practiceRowTop }), stage).toEqual([]);
  await page.evaluate(() => {
    window.addEventListener("scroll", () => { document.body.dataset.pageScrolled = "true"; }, { once: true });
  });
  for (let turn = 1; turn <= 20; turn++) {
    const now = board.getByTestId("pro-now");
    const team = (await now.getAttribute("data-team")) as "ours" | "theirs";
    const pick = (await now.getAttribute("data-kind")) === "pick";
    const [champion, lane] = pick ? PRO_PLAN[team][cursor[team]++]! : [PRO_PLAN.bans[cursor.ban++]!, null];
    await check(`Turn ${turn} before preview`);
    await expect(confirm).toHaveAttribute("aria-disabled", "true");
    const tile = board.locator(`.tile[data-champion="${champion}"]`);
    await search.fill((await tile.locator(".tile-name").innerText()).trim());
    expect(await seenProblems(tile), `Turn ${turn} search result`).toEqual([]);
    await tile.click();
    if (pick) await board.locator(`.pro-lane-choice [data-position="${lane ?? "none"}"]`).click();
    await search.fill("");
    await expect(board).toHaveAttribute("data-played", String(turn - 1));
    await expect(board.getByTestId("pro-preview")).toHaveAttribute("data-empty", "false");
    await check(`Turn ${turn} preview of ${champion}`);
    await confirm.click();
    await expect(board).toHaveAttribute("data-played", String(turn));
    expect(await page.evaluate(() => window.scrollY || document.body.dataset.pageScrolled || 0), `Turn ${turn} scrolled the page`).toBe(0);
  }
  await expect(board).toHaveAttribute("data-complete", "true");
}
