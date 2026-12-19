import { expect, test, type Locator, type Page } from "@playwright/test";
import { newCursor, openPro, playPro, seenProblems } from "./support";

// How the screens sit in their boxes, on every screen, in English and Korean, from a 1440 desktop to a 360 phone:
//  - a number never sits alone on a line (a count such as "1" or "4:18" cut off from the words it belongs to),
//  - nothing sticks out of the card, panel or tile that holds it, nothing is cut off by an overflow rule, the page never
//    scrolls sideways, and boxes in one row or grid never overlap each other,
//  - the first screen of a desktop (1440x900 and 1280x720) is the screen a coach decides from: on the lane compare both
//    candidates of every lane with their numbers and the way into the board; on the board the decision, the champion search
//    and the first tiles; on the match scene the map, the rail under it with every stop, the moment card beside it (the clock,
//    how far it is from the first involvement, who is on the map) and the timeline that starts next to the map,
//  - on a phone the controls are big enough to touch.
const sizes = [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  // Either side of the layout's breakpoints (1100, 960 and 680), where a column changes its width the most.
  { width: 1100, height: 800 },
  { width: 960, height: 800 },
  { width: 820, height: 1000 },
  { width: 680, height: 900 },
  { width: 600, height: 900 },
  { width: 390, height: 844 },
  { width: 360, height: 740 },
];
const locales = ["en", "ko"] as const;
type Locale = (typeof locales)[number];

async function open(page: Page, locale: Locale, size: { width: number; height: number }) {
  await page.setViewportSize(size);
  await page.goto("/");
  await page.locator(".lane-column").first().waitFor();
  if ((await page.locator("html").getAttribute("lang")) !== locale) await page.locator(".locale-switch").click();
  await expect(page.locator("html")).toHaveAttribute("lang", locale);
}

interface Problem {
  kind: "orphan" | "outside" | "clipped" | "overlap";
  text: string;
  detail: string;
}

/** The four problems, found in the page as it is now. */
async function findProblems(page: Page): Promise<Problem[]> {
  return page.evaluate(() => {
    const problems: { kind: "orphan" | "outside" | "clipped" | "overlap"; text: string; detail: string }[] = [];
    const visible = (element: Element) => {
      const style = getComputedStyle(element);
      const box = element.getBoundingClientRect();
      return style.visibility !== "hidden" && style.display !== "none" && box.width > 0 && box.height > 0;
    };
    // .lead-value, .moment-clock and .pick-no b are display numerals, and .strip-n and .stop-time are labels of a grid cell and of a stop on a rail:
    // each is set on a line of its own on purpose.
    const ignored = "svg, option, script, style, .visually-hidden, select, textarea, input, .face-text, .map, .lead-value, .moment-clock, .pick-no b, .strip-n, .stop-time";
    const numeric = /^[\d.,:/%+\-–·()]+$/;

    // 1. A number alone on a line. Every block with text is read word by word, in order, across its inline children.
    const words = (root: Element) => {
      const found: { text: string; top: number; bottom: number }[] = [];
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const parent = node.parentElement;
        if (!parent || parent.closest(ignored) || !visible(parent)) continue;
        const text = node.textContent ?? "";
        for (const match of text.matchAll(/\S+/g)) {
          const range = document.createRange();
          range.setStart(node, match.index!);
          range.setEnd(node, match.index! + match[0].length);
          const rect = range.getClientRects()[0];
          if (rect && rect.width > 0) found.push({ text: match[0], top: rect.top, bottom: rect.bottom });
        }
      }
      return found;
    };
    const blocks = [...document.querySelectorAll("main *, footer *")].filter((element) => {
      if (element.closest(ignored) || !visible(element)) return false;
      const display = getComputedStyle(element).display;
      return !display.startsWith("inline") || display === "inline-block" || display === "inline-flex" || display === "inline-grid";
    });
    for (const block of blocks) {
      const list = words(block);
      if (list.length < 2) continue;
      const lines: { text: string[]; bottom: number }[] = [];
      for (const word of list) {
        const centre = (word.top + word.bottom) / 2;
        const line = lines[lines.length - 1];
        if (line && centre <= line.bottom) {
          line.text.push(word.text);
          line.bottom = Math.max(line.bottom, word.bottom);
        } else lines.push({ text: [word.text], bottom: word.bottom });
      }
      if (lines.length < 2) continue;
      for (const line of lines) {
        const only = line.text[0]!;
        const alone = line.text.length === 1 && ((/\d/.test(only) && numeric.test(only)) || /^[·/]$/.test(only));
        if (alone) problems.push({ kind: "orphan", text: (block.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 70), detail: `line "${line.text[0]}"` });
      }
    }

    // 2. Something sticks out of the box that holds it.
    const holders = ".lane-column, .candidate, .cand-card, .tile, .pick-row, .event, .memo-item, .team, .board-center, .evidence, .memo-panel, .lane-leads, .conditions, .edge, .evidence-line, .hold, .chooser, .candidate-chip, .pro-team, .pro-pick, .pro-ban, .pro-lane, .roster-chip, .moment, .pro-decision, .pro-preview, .pro-setup, .mode-card, .pro-strip, .pro-now";
    const skip = ".map, .map *, .visually-hidden, .face img, .face-text, .leaders, .leaders *";
    for (const element of document.querySelectorAll("main *, header *, footer *")) {
      if (element.matches(skip) || !visible(element)) continue;
      const holder = element.parentElement?.closest(holders);
      if (!holder || holder === element) continue;
      const box = element.getBoundingClientRect();
      const out = holder.getBoundingClientRect();
      if (box.right > out.right + 1.5 || box.left < out.left - 1.5) {
        problems.push({ kind: "outside", text: (element.textContent ?? "").trim().slice(0, 50) || element.className.toString(), detail: `${element.tagName.toLowerCase()}.${element.className} in ${holder.className.toString().split(" ")[0]}: ${Math.round(box.left)}-${Math.round(box.right)} vs ${Math.round(out.left)}-${Math.round(out.right)}` });
      }
    }
    // Labels on the map stay inside the map.
    const map = document.querySelector(".map");
    if (map) {
      const mapBox = map.getBoundingClientRect();
      for (const label of map.querySelectorAll(".marker b, .marker .face")) {
        if (!visible(label)) continue;
        const box = label.getBoundingClientRect();
        if (box.left < mapBox.left - 1 || box.right > mapBox.right + 1 || box.top < mapBox.top - 1 || box.bottom > mapBox.bottom + 1) {
          problems.push({ kind: "outside", text: (label.textContent ?? "").trim() || "portrait", detail: `map label ${Math.round(box.left)}-${Math.round(box.right)} vs map ${Math.round(mapBox.left)}-${Math.round(mapBox.right)}` });
        }
      }
    }

    // 3. Cut off by an overflow rule, or wider than the page.
    for (const element of document.querySelectorAll("main *, header *, footer *")) {
      if (!visible(element) || element.closest(".visually-hidden, .map, .face")) continue;
      const style = getComputedStyle(element);
      if ((style.overflowX === "hidden" || style.overflowX === "clip") && element.scrollWidth > element.clientWidth + 1) {
        problems.push({ kind: "clipped", text: (element.textContent ?? "").trim().slice(0, 50), detail: `${element.tagName.toLowerCase()}.${element.className} scrollWidth ${element.scrollWidth} > ${element.clientWidth}` });
      }
      if (element.tagName === "BUTTON" && element.scrollWidth > element.clientWidth + 1) {
        problems.push({ kind: "clipped", text: (element.textContent ?? "").trim().slice(0, 50), detail: `button scrollWidth ${element.scrollWidth} > ${element.clientWidth}` });
      }
    }
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth) {
      problems.push({ kind: "clipped", text: "page", detail: `page is ${document.documentElement.scrollWidth} wide in ${document.documentElement.clientWidth}` });
    }

    // 4. Boxes laid out side by side in one row or grid do not overlap. (Markers on the map are fanned over each other on
    // purpose and positioned boxes are left out; the stops under the map's rail are positioned, so they are checked apart.)
    const rows = [
      ".mast-inner", ".page-title", ".conditions", ".field", ".lane-columns", ".lane-head", ".lane-actions", ".compare-head", ".candidate-pair", ".candidate-line",
      ".lead-grid", ".cand-cards", ".cand-top", ".center-head", ".center-title", ".vsline", ".board-grid", ".pick-row", ".pick-main", ".confirm-actions", ".chooser-head",
      ".chooser-filters", ".tiles", ".evidence-line", ".first-involvement", ".section-title", ".candidate-switch", ".evidence-grid", ".rail-controls",
      ".moments-head", ".source-row", ".event-list", ".event", ".memo", ".memo-actions", ".candidate-notes",
      ".pro-top", ".pro-setup-groups", ".pro-setup-group", ".strip-head", ".pro-now", ".pro-grid", ".pro-pick", ".pro-decision-main", ".roster-row",
      ".moment-head", ".moment-actions", ".pro-lane", ".pro-lane-sets", ".mode-switch", ".pro-lane-choice", ".pro-confirm-ask", ".scene-meta",
    ];
    const overlap = (a: DOMRect, b: DOMRect) => {
      const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      return width > 1.5 && height > 1.5 ? `${Math.round(width)}x${Math.round(height)}` : null;
    };
    for (const selector of rows) {
      for (const container of document.querySelectorAll(selector)) {
        if (!visible(container) || container.closest(".visually-hidden")) continue;
        const children = [...container.children].filter((child) => {
          const position = getComputedStyle(child).position;
          return visible(child) && position !== "absolute" && position !== "fixed";
        });
        for (let first = 0; first < children.length; first += 1) {
          for (let second = first + 1; second < children.length; second += 1) {
            const size = overlap(children[first]!.getBoundingClientRect(), children[second]!.getBoundingClientRect());
            if (size) {
              problems.push({
                kind: "overlap",
                text: (container.textContent ?? "").trim().slice(0, 40),
                detail: `${selector}: ${children[first]!.className || children[first]!.tagName} and ${children[second]!.className || children[second]!.tagName} overlap by ${size}`,
              });
            }
          }
        }
      }
    }
    const stops = [...document.querySelectorAll(".rail-stops .stop")].filter(visible);
    for (let first = 0; first < stops.length; first += 1) {
      for (let second = first + 1; second < stops.length; second += 1) {
        const size = overlap(stops[first]!.getBoundingClientRect(), stops[second]!.getBoundingClientRect());
        if (size) problems.push({ kind: "overlap", text: `${stops[first]!.textContent} ${stops[second]!.textContent}`, detail: `rail stops overlap by ${size}` });
      }
    }
    return problems;
  });
}

for (const locale of locales) {
  for (const size of sizes) {
    test(`text sits in its boxes on every screen, ${locale} ${size.width}x${size.height}`, async ({ page }) => {
      await open(page, locale, size);
      const tag = `${locale} ${size.width}x${size.height}`;
      const check = async (name: string) => expect(await findProblems(page), `${tag} ${name}`).toEqual([]);

      await check("lane compare");
      await page.locator(".details-toggle").click();
      await check("lane compare, details open");

      await page.locator('.lane-column[data-lane="bot"] .primary').click();
      await page.getByTestId("board").waitFor();
      await check("board");
      await page.locator('.tile[data-champion="Lulu"]').click();
      await page.locator('.chooser .check input[type="checkbox"]').check();
      await page.locator('.chooser .seg [data-mode="banOurs"]').click();
      for (const champion of ["Syndra", "Azir", "Kaisa", "LeeSin"]) {
        const tile = page.locator(`.tile[data-champion="${champion === "Kaisa" ? "Kai'Sa" : champion === "LeeSin" ? "Lee Sin" : champion}"]`);
        if ((await tile.getAttribute("data-selectable")) === "true") await tile.click();
      }
      await page.locator('.chooser .seg [data-mode="pick"]').click();
      await page.getByTestId("confirm-pick").click();
      await check("board with a pick, bans and refused champions listed");

      await page.getByTestId("open-scene").click();
      await page.locator('.event[data-time="258"]').click();
      await page.locator("#memo-text").fill(locale === "ko" ? "룰루는 상대 자료가 없어요. 4:18 강가 합류를 확인." : "Lulu has no games of theirs; check the 4:18 river join.");
      await page.locator(".memo button").click();
      await check("match scene with a saved memo");
    });
  }

  for (const size of sizes) {
    test(`the pro-order practice sits in its boxes from the empty start to the finished draft, ${locale} ${size.width}x${size.height}`, async ({ page }) => {
      await page.setViewportSize(size);
      await openPro(page, locale);
      const tag = `${locale} ${size.width}x${size.height}`;
      const check = async (name: string) => expect(await findProblems(page), `${tag} ${name}`).toEqual([]);
      await check("practice, empty start");
      const cursor = newCursor();
      await playPro(page, cursor, 8); // two turns of one team in a row are next
      await check("practice, a run of picks");
      await page.locator(".pro-chooser .check input").check();
      await page.locator("#chooser-search").fill(locale === "ko" ? "아" : "a");
      await check("practice, refused champions listed and a search typed");
      await page.locator("#chooser-search").fill("");
      await playPro(page, cursor, 20);
      await check("practice, finished with the matchups");
      await page.getByTestId("side-red").click();
      await check("practice, the other side");
    });

    test(`the scene sits in its boxes when zoomed, with no recorded position, and with a single scene, ${locale} ${size.width}x${size.height}`, async ({ page }) => {
      await open(page, locale, size);
      const tag = `${locale} ${size.width}x${size.height}`;
      const check = async (name: string) => expect(await findProblems(page), `${tag} ${name}`).toEqual([]);
      // Candidate B of the bot lane: the game has a scene with no recorded position and a jungler that was not seen.
      await page.locator('.lane-column[data-lane="bot"] .candidate[data-slot="1"] .evidence-choice').click();
      await page.locator('.lane-column[data-lane="bot"] .lane-actions .secondary').click();
      await page.getByTestId("moment").waitFor();
      await check("scene, a player the data did not place");
      await page.getByTestId("zoom-toggle").click();
      await check("scene, zoomed");
      await page.locator('.event[data-time="240"]').click();
      await check("scene, no recorded position");
      await page.getByTestId("scene-back").click();
      // The reference scene with a player pointed at, then a lane with a single scene.
      await page.locator('.lane-column[data-lane="bot"] .candidate[data-slot="0"] .evidence-choice').click();
      await page.locator('.lane-column[data-lane="top"] .candidate[data-slot="0"] select').selectOption("Jayce");
      await page.locator('.lane-column[data-lane="top"] .lane-actions .secondary').click();
      await page.getByTestId("moment").waitFor();
      await check("scene, a single scene with no first involvement");
      await page.locator(".roster-chip").first().hover();
      await check("scene, a player pointed at");
    });
  }

  for (const size of sizes.slice(0, 2)) {
    const tag = `${locale} ${size.width}x${size.height}`;
    const inView = (box: { y: number; height: number }) => box.y >= 0 && box.y + box.height <= size.height;

    test(`first screen of the lane compare: both candidates of every lane, their numbers and the way into the board, ${tag}`, async ({ page }) => {
      await open(page, locale, size);
      const numeralTops: Record<number, number[]> = { 0: [], 1: [] };
      for (const lane of ["top", "mid", "bot"]) {
        const column = page.locator(`.lane-column[data-lane="${lane}"]`);
        for (const button of [column.locator(".lane-actions .primary"), column.locator(".lane-actions .secondary")]) {
          expect(inView((await button.boundingBox())!), `${lane}: the way into the board and the scene is on the first screen`).toBe(true);
        }
        const cards = [(await column.locator('.candidate[data-slot="0"]').boundingBox())!, (await column.locator('.candidate[data-slot="1"]').boundingBox())!];
        // A and B are two columns of one row.
        expect(Math.abs(cards[0]!.y - cards[1]!.y), `${lane}: A and B start at one height`).toBeLessThanOrEqual(1);
        expect(cards[0]!.x + cards[0]!.width, `${lane}: A is left of B`).toBeLessThanOrEqual(cards[1]!.x + 1);
        for (const slot of [0, 1]) {
          const card = column.locator(`.candidate[data-slot="${slot}"]`);
          // The name (the picker) and the number with its denominator are in view without scrolling, and the number is not empty.
          expect(inView((await card.locator("select").boundingBox())!), `${lane} candidate ${slot}: the name is in view`).toBe(true);
          const number = (await card.locator(".candidate-data").boundingBox())!;
          expect(inView(number), `${lane} candidate ${slot}: the number is in view`).toBe(true);
          await expect(card.locator(".candidate-data")).toContainText(/\d/);
          numeralTops[slot]!.push(Math.round(number.y));
        }
        // The gold lead block starts on the first screen too.
        expect((await column.locator(".lane-leads").boundingBox())!.y, `${lane}: the gold lead starts in view`).toBeLessThan(size.height - 40);
      }
      // The same candidate of the three lanes has its number at one height.
      for (const slot of [0, 1]) expect(new Set(numeralTops[slot]).size, `numbers of candidate ${slot} line up across the lanes: ${numeralTops[slot]}`).toBe(1);
      // Pressing the button opens the board on that lane, with the lane's candidates.
      await page.locator('.lane-column[data-lane="mid"] .lane-actions .primary').click();
      await expect(page.getByTestId("board")).toBeVisible();
      await expect(page.locator('.cand-card[data-slot="0"]')).toContainText(locale === "ko" ? "아리" : "Ahri");
    });

    test(`first screen of the board: the decision, the champion search and the first tiles, ${tag}`, async ({ page }) => {
      await open(page, locale, size);
      await page.locator('.lane-column[data-lane="bot"] .lane-actions .primary').click();
      await page.getByTestId("board").waitFor();
      for (const slot of [0, 1]) expect(inView((await page.locator(`.cand-card[data-slot="${slot}"]`).boundingBox())!), `candidate ${slot} is in view`).toBe(true);
      expect(inView((await page.getByTestId("confirm-pick").boundingBox())!), "the confirm button is in view").toBe(true);
      expect(inView((await page.getByTestId("undo-draft").boundingBox())!), "undo is in view").toBe(true);
      expect(inView((await page.locator("#chooser-search").boundingBox())!), "the champion search is in view").toBe(true);
      const firstTile = (await page.locator(".tile").first().boundingBox())!;
      expect(firstTile.y, "the first row of champions starts on the first screen").toBeLessThan(size.height - 40);
      // The board uses the whole width: the two team panels sit at the page's gutters and the centre has room.
      const ours = (await page.locator(".team.ours").boundingBox())!;
      const theirs = (await page.locator(".team.theirs").boundingBox())!;
      const centre = (await page.locator(".board-center").boundingBox())!;
      expect(Math.abs(ours.x - 32), "our panel starts at the gutter").toBeLessThanOrEqual(1);
      expect(Math.abs(theirs.x + theirs.width - (size.width - 32)), "their panel ends at the gutter").toBeLessThanOrEqual(1);
      expect(centre.width, "the centre is wide enough for two candidates and the tiles").toBeGreaterThanOrEqual(520);
      // The search sits above the tiles, close to the decision: no longer scroll between the two.
      const search = (await page.locator("#chooser-search").boundingBox())!;
      const confirm = (await page.getByTestId("confirm-pick").boundingBox())!;
      expect(search.y - (confirm.y + confirm.height), "the search follows the confirm bar closely").toBeLessThan(160);
    });

    test(`first screen of the match scene: the map, the rail with its stops, and the moment beside them, ${tag}`, async ({ page }) => {
      await open(page, locale, size);
      await page.locator('.lane-column[data-lane="bot"] .lane-actions .primary').click();
      await page.locator('.tile[data-champion="Lulu"]').click();
      await page.getByTestId("open-scene").click();
      // The rail is in view and is clicked in place, so the page is not scrolled to reach the row.
      await page.locator('.rail-stops .stop[data-time="258"]').click();
      const map = (await page.locator(".map").boundingBox())!;
      expect(map.width, "the map is big enough to read").toBeGreaterThanOrEqual(360);
      expect(inView(map), "the whole map is in view").toBe(true);
      expect(inView((await page.locator(".rail input").boundingBox())!), "the slider under the map is in view").toBe(true);
      for (const stop of await page.locator(".rail-stops .stop").all()) expect(inView((await stop.boundingBox())!), "every stop of the rail is in view").toBe(true);
      expect(inView((await page.locator(".rail-controls").boundingBox())!), "the step buttons are in view").toBe(true);
      expect(inView((await page.locator(".map-clock").boundingBox())!), "the scene clock is in view").toBe(true);
      expect(inView((await page.getByTestId("scene-back").boundingBox())!), "the way back is in view").toBe(true);
      // The moment card says what the map shows: the clock, how far it is from the first involvement, who is on the map.
      expect(inView((await page.getByTestId("moment").boundingBox())!), "the moment card is in view").toBe(true);
      expect(inView((await page.getByTestId("scene-delta").boundingBox())!), "the distance from the first involvement is in view").toBe(true);
      expect(inView((await page.getByTestId("go-first").boundingBox())!), "the way to the first involvement is in view").toBe(true);
      expect(inView((await page.getByTestId("zoom-toggle").boundingBox())!), "the zoom is in view").toBe(true);
      expect(await page.locator(".roster-chip").count(), "the players of the moment are listed").toBeGreaterThanOrEqual(5);
      for (const chip of await page.locator(".roster-chip").all()) expect(inView((await chip.boundingBox())!), "every listed player is in view").toBe(true);
      // The timeline is beside the map, starting where the map starts, and its first rows are in view.
      const timeline = (await page.locator(".timeline").boundingBox())!;
      expect(timeline.x, "the timeline is right of the map").toBeGreaterThanOrEqual(map.x + map.width);
      expect(Math.abs(timeline.y - map.y), "the timeline starts at the height of the map").toBeLessThanOrEqual(2);
      expect(inView((await page.getByTestId("first-involvement-time").boundingBox())!), "the first involvement is in view").toBe(true);
      for (const row of await page.locator(".event").all()) expect(inView((await row.boundingBox())!), "every key moment is in view, whole").toBe(true);
      expect(inView((await page.locator('.event[aria-pressed="true"]').boundingBox())!), "the current scene is in view in the timeline").toBe(true);
    });

    // The example of the brief: 3:25 river, 3:42 tower dive (the first involvement), 4:18 fight. Opening the scene, jumping to the
    // first involvement and stepping on to the next observation must leave the map, the rail with its times, the controls, the
    // moment card and every row of the list whole on the first screen, with nothing scrolled and no focus moved by the page.
    // "In view" is not taken from the boxes alone: a row hidden by an inner scroll area or lying under something else fails too.
    test(`first screen of the match scene, the 3:25 -> 3:42 -> 4:18 example: every row whole, nothing scrolled, ${tag}`, async ({ page }) => {
      await open(page, locale, size);
      await page.locator('.lane-column[data-lane="bot"] .lane-actions .primary').click();
      await page.locator('.tile[data-champion="Lulu"]').click();
      await page.getByTestId("open-scene").click();
      await page.getByTestId("moment").waitFor();
      const rows = page.locator(".event");
      await expect(rows).toHaveCount(4);
      const stage = async (name: string, focused?: string) => {
        const seen = async (label: string, target: Locator) => expect(await seenProblems(target), `${tag} ${name}: ${label}`).toEqual([]);
        await seen("the map", page.locator(".map"));
        await seen("the clock on the map", page.locator(".map-clock"));
        await seen("the step buttons", page.locator(".rail-controls"));
        await seen("the slider", page.locator(".rail input"));
        for (const stop of await page.locator(".rail-stops .stop").all()) await seen("a time under the rail", stop);
        await seen("the note under the rail", page.getByTestId("rail-note"));
        await seen("the moment card", page.getByTestId("moment"));
        await seen("the distance from the first involvement", page.getByTestId("scene-delta"));
        await seen("the way to the first involvement", page.getByTestId("go-first"));
        await seen("the zoom", page.getByTestId("zoom-toggle"));
        await seen("the verdict", page.locator(".verdict"));
        for (let index = 0; index < 4; index += 1) await seen(`row ${index + 1} of the list (the one before the first involvement, the first involvement and the last scene included)`, rows.nth(index));
        await seen("the current scene row", page.locator('.event[aria-pressed="true"]'));
        // The list is the one box that may scroll inside itself, and four rows need no scrollbar of their own.
        const spare = await page.locator(".event-list").evaluate((node) => node.scrollHeight - node.clientHeight);
        expect(spare, `${tag} ${name}: the list of four rows scrolls inside itself by ${spare}px`).toBeLessThanOrEqual(1);
        if (focused) await expect(page.getByTestId(focused), `${tag} ${name}: the page moved focus`).toBeFocused();
      };
      await stage("opened");
      await page.getByTestId("go-first").click();
      await expect(page.locator(".map-clock")).toHaveText("3:42");
      await stage("the first involvement", "go-first");
      await page.getByTestId("next-observation").click();
      await expect(page.locator(".map-clock")).toHaveText("4:18");
      await expect(rows.nth(3)).toHaveAttribute("aria-pressed", "true");
      await stage("the last scene, 4:18", "next-observation");
      await page.getByTestId("prev-observation").click();
      await page.getByTestId("prev-observation").click();
      await expect(page.locator(".map-clock")).toHaveText("3:25");
      await stage("the scene before the first involvement, 3:25", "prev-observation");
    });
  }

  for (const size of sizes.slice(-2)) {
    test(`on a phone the controls are big enough to touch, ${locale} ${size.width}x${size.height}`, async ({ page }) => {
      await open(page, locale, size);
      const heights = (selector: string) => page.locator(selector).evaluateAll((nodes) => nodes.filter((node) => (node as HTMLElement).offsetParent !== null).map((node) => Math.round(node.getBoundingClientRect().height)));
      const atLeast = async (selector: string, minimum: number) => {
        const found = await heights(selector);
        expect(found.length, `${selector} exists`).toBeGreaterThan(0);
        expect(Math.min(...found), `${selector}: tallest target of ${found}`).toBeGreaterThanOrEqual(minimum);
      };
      await atLeast(".tab", 44);
      await atLeast(".locale-switch", 40);
      await atLeast(".conditions select", 40);
      await atLeast(".conditions .chip", 40);
      await atLeast(".lane-actions button", 40);
      await atLeast(".candidate select", 40);
      await atLeast(".evidence-choice", 40);
      // The way into the board of the first lane is on the first screen of the phone.
      const first = (await page.locator(".lane-column").first().locator(".lane-actions .primary").boundingBox())!;
      expect(first.y + first.height, "the first lane's way into the board is on the first screen").toBeLessThanOrEqual(size.height);

      await page.locator('.lane-column[data-lane="bot"] .lane-actions .primary').click();
      await page.getByTestId("board").waitFor();
      await atLeast(".confirm", 44);
      await atLeast(".confirm-actions .secondary", 44);
      await atLeast(".tile", 40);
      await atLeast(".pick-main", 44);
      await atLeast(".chooser .chip", 40);
      await page.getByTestId("open-scene").click();
      await atLeast(".event", 44);
      await atLeast(".rail-controls button", 40);
      await atLeast(".back-link", 40);
      await atLeast(".candidate-chip", 40);
      await atLeast(".memo button", 44);
      await page.locator('.screen-nav [data-screen="board"]').click();
      await page.getByTestId("mode-pro").click();
      await atLeast(".strip-button", 44);
      await atLeast(".pro-center .confirm", 44);
      await atLeast(".pro-chooser .chip", 40);
      const outside = await page.locator(".strip-button").evaluateAll((buttons) =>
        buttons.filter((button) => button.getBoundingClientRect().bottom > button.parentElement!.getBoundingClientRect().bottom + 0.5)
          .map((button) => button.parentElement!.dataset.turn),
      );
      expect(outside, "phone touch targets must fit their order row").toEqual([]);
    });
  }
}
