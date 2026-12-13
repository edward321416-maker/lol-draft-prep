import { expect, test, type Page } from "@playwright/test";

// How the text sits in its boxes, on every screen, in English and Korean, from a 1440 desktop to a 360 phone:
//  - a number never sits alone on a line (a count such as "1" or "4:18" cut off from the words it belongs to),
//  - nothing sticks out of the card, panel or tile that holds it, and nothing is cut off by an overflow rule,
//  - the first screen of a desktop shows the way into the board for every lane, with both candidates of every lane in view.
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
  kind: "orphan" | "outside" | "clipped";
  text: string;
  detail: string;
}

/** The three problems, found in the page as it is now. */
async function findProblems(page: Page): Promise<Problem[]> {
  return page.evaluate(() => {
    const problems: { kind: "orphan" | "outside" | "clipped"; text: string; detail: string }[] = [];
    const visible = (element: Element) => {
      const style = getComputedStyle(element);
      const box = element.getBoundingClientRect();
      return style.visibility !== "hidden" && style.display !== "none" && box.width > 0 && box.height > 0;
    };
    const ignored = "svg, option, script, style, .visually-hidden, select, textarea, input, .face-text, .map";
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
    const holders = ".lane-column, .candidate, .cand-card, .tile, .pick-row, .event, .memo-item, .team, .board-center, .evidence, .memo-panel, .lane-leads, .conditions, .edge, .evidence-line, .hold, .chooser, .candidate-chip";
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

  for (const size of sizes.slice(0, 2)) {
    test(`the way into each lane's board, and both candidates of every lane, are on the first screen, ${locale} ${size.width}x${size.height}`, async ({
      page,
    }) => {
      await open(page, locale, size);
      for (const lane of ["top", "mid", "bot"]) {
        const column = page.locator(`.lane-column[data-lane="${lane}"]`);
        for (const button of [column.locator(".lane-actions .primary"), column.locator(".lane-actions .secondary")]) {
          const box = (await button.boundingBox())!;
          expect(box.y + box.height, `${lane}: the button is above the fold of ${size.height}px`).toBeLessThanOrEqual(size.height);
        }
        // Both candidates are in view: the cards of A and B end above the fold on a 900px screen.
        if (size.height >= 900) {
          for (const slot of [0, 1]) {
            const card = (await column.locator(`.candidate[data-slot="${slot}"]`).boundingBox())!;
            expect(card.y + card.height, `${lane} candidate ${slot}: in view`).toBeLessThanOrEqual(size.height);
          }
        }
      }
      // Pressing the button opens the board on that lane, with the lane's candidates.
      await page.locator('.lane-column[data-lane="mid"] .lane-actions .primary').click();
      await expect(page.getByTestId("board")).toBeVisible();
      await expect(page.locator('.cand-card[data-slot="0"]')).toContainText(locale === "ko" ? "아리" : "Ahri");
    });
  }
}
