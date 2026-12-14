import { expect, test, type Page } from "@playwright/test";
import { fixtureGames } from "../src/data/fixtures/games";
import { measureText } from "./support";

// The match scene reads the first involvement before and after: the map, the rail under it, the moment card and the timeline
// change together; every position is the one the record holds; the rail's spacing is the game clock; a scene without recorded
// positions, a single scene, a game with no first involvement and a zoomed map are all handled; nothing plays by itself.

const game = (id: string) => fixtureGames.find((entry) => entry.gameId === id)!;
const reference = game("VG-011"); // Delta Drift (blue) against Lantern Club (red): the scenes 3:05, 3:25, 3:42 and 4:18 of the demo
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

async function open(page: Page, locale: "en" | "ko") {
  await page.goto("/");
  await page.locator(".lane-column").first().waitFor();
  if ((await page.locator("html").getAttribute("lang")) !== locale) await page.locator(".locale-switch").click();
  await expect(page.locator("html")).toHaveAttribute("lang", locale);
}

/** The League reference scene of Ezreal + Lulu against the opponent's usual bot lane, opened from the board. */
async function openReferenceScene(page: Page, locale: "en" | "ko" = "en") {
  await open(page, locale);
  await page.locator('.lane-column[data-lane="bot"] .lane-actions .primary').click();
  await page.locator('.tile[data-champion="Lulu"]').click();
  await page.getByTestId("open-scene").click();
  await expect(page.getByTestId("moment")).toBeVisible();
}

const markers = (page: Page) => page.locator('[data-testid="match-map"] .marker');
const eventRow = (page: Page, seconds: number) => page.locator(`.event[data-time="${seconds}"]`);

/** The recorded players of the reference game at a second of the bot lane. */
function recordedAt(seconds: number) {
  const event = reference.earlyEvents.find((entry) => entry.lane === "bot" && entry.t === seconds)!;
  return event.positions.status === "observed" ? event.positions.players : [];
}

test("the scene opens on the first involvement, plays nothing by itself, and says how far each scene is from it", async ({ page }) => {
  await openReferenceScene(page);
  await expect(page.locator(".moment-clock")).toHaveText("3:42");
  await expect(page.getByTestId("scene-delta")).toHaveText("● At the first involvement");
  await expect(page.getByTestId("scene-delta")).toHaveAttribute("data-relation", "at");
  await expect(page.getByTestId("first-involvement-time")).toContainText("3:42");
  // Nothing plays by itself: the same scene is still open after the playback step has passed.
  await page.waitForTimeout(2800);
  await expect(page.locator(".map-clock")).toHaveText("3:42");
  await expect(page.getByRole("button", { name: "▶ Play" })).toBeVisible();
  // Every scene of the list says how many seconds it is from the first involvement.
  await expect(eventRow(page, 185)).toContainText("37 s before the first involvement");
  await expect(eventRow(page, 205)).toContainText("17 s before the first involvement");
  await expect(eventRow(page, 222)).toContainText("At the first involvement");
  await expect(eventRow(page, 258)).toContainText("36 s after the first involvement");
  await expect(eventRow(page, 185)).toHaveAttribute("data-relation", "before");
  await expect(eventRow(page, 258)).toHaveAttribute("data-relation", "after");
});

test("the map, the rail, the moment and the timeline change together, at the recorded positions", async ({ page }) => {
  await openReferenceScene(page);
  const jungler = markers(page).filter({ has: page.locator(".star") });
  const seen: Record<number, { x: number; y: number }> = {};
  for (const seconds of [185, 205, 222, 258]) {
    await eventRow(page, seconds).click();
    const label = clock(seconds);
    await expect(page.locator(".map-clock")).toHaveText(label);
    await expect(page.locator(".moment-clock")).toHaveText(label);
    await expect(eventRow(page, seconds)).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(`.rail-stops .stop[data-time="${seconds}"]`)).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".rail input")).toHaveValue(String(seconds));
    await expect(page.locator(".rail input")).toHaveAttribute("aria-valuetext", new RegExp(`^${label} `));

    // Every drawn portrait sits at the coordinates the record holds for that player at that second, and nobody else is drawn.
    const players = recordedAt(seconds);
    await expect(markers(page)).toHaveCount(players.length);
    for (const player of players) {
      const side = player.side === "red" ? "opponent" : "candidate";
      const marker = page.locator(`[data-testid="match-map"] .marker[data-side="${side}"][data-position="${player.position}"]`);
      await expect(marker).toHaveCount(1);
      expect(Number(await marker.getAttribute("data-x"))).toBeCloseTo(player.x, 5);
      expect(Number(await marker.getAttribute("data-y"))).toBeCloseTo(player.y, 5);
    }
    // The list beside the map names the same players.
    await expect(page.locator(".roster-chip")).toHaveCount(new Set([...players.map((player) => `${player.side}${player.position}`), ...reference.earlyEvents.find((entry) => entry.lane === "bot" && entry.t === seconds)!.participants.blue.map((p) => `blue${p}`), ...reference.earlyEvents.find((entry) => entry.lane === "bot" && entry.t === seconds)!.participants.red.map((p) => `red${p}`)]).size);
    if (await jungler.count()) seen[seconds] = { x: Number(await jungler.getAttribute("data-x")), y: Number(await jungler.getAttribute("data-y")) };
  }
  // The jungler stands somewhere else in the river at 3:25 than in the lane at 3:42: the picture moved with the scene.
  expect(seen[205]).toBeDefined();
  expect(seen[222]).toBeDefined();
  expect(Math.hypot(seen[205]!.x - seen[222]!.x, seen[205]!.y - seen[222]!.y)).toBeGreaterThan(0.01);
  // Before the jungler arrives (3:05) there is no jungler on the map at all: nothing is drawn where nobody was recorded.
  await eventRow(page, 185).click();
  await expect(page.locator('[data-testid="match-map"] .marker[data-position="jungle"]')).toHaveCount(0);
  await expect(page.locator('.roster-chip[data-position="jungle"]')).toHaveCount(0);
});

test("the rail's spacing is the game clock: scenes of unequal gaps are drawn with unequal gaps", async ({ page }) => {
  await openReferenceScene(page);
  const centre = async (seconds: number) => {
    const box = (await page.locator(`.rail-stops .stop[data-time="${seconds}"]`).boundingBox())!;
    return box.x + box.width / 2;
  };
  const [a, b, c, d] = [await centre(185), await centre(205), await centre(222), await centre(258)];
  expect((b - a) / (c - b)).toBeCloseTo(20 / 17, 1);
  expect((d - c) / (c - b)).toBeCloseTo(36 / 17, 1);
  // It says which stretch of the window it draws, and that the gaps are to scale.
  await expect(page.getByTestId("rail-note")).toContainText("of 10:00");
  await expect(page.getByTestId("rail-note")).toContainText("The gaps are to scale");
  // The first involvement is marked on the rail with a star.
  await expect(page.locator(".rail-stops li.first .stop-time")).toHaveText("★ 3:42");
  // The slider thumb stands where the open scene is on that same clock.
  await eventRow(page, 205).click();
  const slider = (await page.locator(".rail input").boundingBox())!;
  const thumb = slider.x + 8 + ((205 - 165) / (270 - 165)) * (slider.width - 16);
  expect(Math.abs(thumb - (await centre(205)))).toBeLessThan(3);
  // Pressing a stop opens that scene.
  await page.locator('.rail-stops .stop[data-time="258"]').click();
  await expect(page.locator(".map-clock")).toHaveText("4:18");
});

test("the first involvement, the previous and the next observation are one press away", async ({ page }) => {
  await openReferenceScene(page);
  await eventRow(page, 185).click();
  await expect(page.getByTestId("prev-observation")).toHaveAttribute("aria-disabled", "true");
  await expect(page.getByTestId("prev-observation")).toHaveAttribute("title", "No earlier scene with recorded positions");
  await page.getByTestId("go-first").click();
  await expect(page.locator(".map-clock")).toHaveText("3:42");
  await expect(page.getByTestId("go-first")).toHaveText("★ First involvement 3:42");
  await page.getByTestId("prev-observation").click();
  await expect(page.locator(".map-clock")).toHaveText("3:25");
  await expect(page.getByTestId("scene-delta")).toHaveText("◂ 17 s before the first involvement");
  await page.getByTestId("next-observation").click();
  await page.getByTestId("next-observation").click();
  await expect(page.locator(".map-clock")).toHaveText("4:18");
  await expect(page.getByTestId("scene-delta")).toHaveText("▸ 36 s after the first involvement");
  await expect(page.getByTestId("next-observation")).toHaveAttribute("aria-disabled", "true");
  await expect(page.getByTestId("next-observation")).toHaveAttribute("title", "No later scene with recorded positions");
  await page.getByTestId("go-first").click();
  await expect(page.locator(".map-clock")).toHaveText("3:42");
  // The slider steps one scene at a time and goes to the ends.
  await page.locator(".rail input").focus();
  await page.keyboard.press("Home");
  await expect(page.locator(".map-clock")).toHaveText("3:05");
  await page.keyboard.press("End");
  await expect(page.locator(".map-clock")).toHaveText("4:18");
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(".map-clock")).toHaveText("3:42");
});

test("a scene with no recorded position is listed and can be opened, but stepping skips it; a player the data did not place says so", async ({ page }) => {
  await open(page, "en");
  // Candidate B of the bot lane (Ezreal + Karma): the Hawks' game has a rotation at 4:00 with no position and a fight at 4:18 without the jungler seen.
  await page.locator('.lane-column[data-lane="bot"] .candidate[data-slot="1"] .evidence-choice').click();
  await page.locator('.lane-column[data-lane="bot"] .lane-actions .secondary').click();
  await expect(page.getByTestId("moment")).toBeVisible();
  await expect(page.locator(".event")).toHaveCount(3);
  await expect(page.locator(".moment-clock")).toHaveText("4:18");
  // The jungler was not placed: the list says "not recorded" for him, and the note names him; no portrait is drawn for him.
  await expect(page.locator('.roster-chip.jungler')).toHaveAttribute("data-observed", "false");
  await expect(page.locator(".moment-note")).toContainText("No position recorded: Vi");
  await expect(page.locator('[data-testid="match-map"] .marker.jungler')).toHaveCount(0);
  // Stepping back skips 4:00 and lands on 3:00.
  await page.getByTestId("prev-observation").click();
  await expect(page.locator(".map-clock")).toHaveText("3:00");
  await page.getByTestId("next-observation").click();
  await expect(page.locator(".map-clock")).toHaveText("4:18");
  // The scene without positions is still in the list: opening it says nothing was recorded, and the zoom is off.
  await eventRow(page, 240).click();
  await expect(page.locator(".map-clock")).toHaveText("4:00");
  await expect(page.locator(".map-empty")).toHaveText("No positions recorded at this moment");
  await expect(markers(page)).toHaveCount(0);
  await expect(page.locator(".moment-note")).toContainText("No position was recorded at this moment");
  await expect(page.getByTestId("zoom-toggle")).toHaveAttribute("aria-disabled", "true");
  // From there, previous and next still go to the nearest scenes that have positions.
  await page.getByTestId("prev-observation").click();
  await expect(page.locator(".map-clock")).toHaveText("3:00");
  await eventRow(page, 240).click();
  await page.getByTestId("next-observation").click();
  await expect(page.locator(".map-clock")).toHaveText("4:18");
});

test("a lane with a single scene and a game with no first involvement are handled and say why", async ({ page }) => {
  await open(page, "en");
  // Top: Jayce against Gnar is the one game of the Hawks with a single scene, and its early data stops at 3:00.
  await page.locator('.candidate[data-lane="top"][data-slot="0"] select').selectOption("Jayce");
  await page.locator('.lane-column[data-lane="top"] .lane-actions .secondary').click();
  await expect(page.getByTestId("moment")).toBeVisible();
  await expect(page.locator(".rail-stops li")).toHaveCount(1);
  await expect(page.locator(".rail-note.single")).toHaveText("Only one scene is recorded in this lane.");
  await expect(page.getByTestId("prev-observation")).toHaveAttribute("aria-disabled", "true");
  await expect(page.getByTestId("next-observation")).toHaveAttribute("aria-disabled", "true");
  await expect(page.getByTestId("go-first")).toHaveAttribute("aria-disabled", "true");
  await expect(page.getByTestId("scene-delta")).toHaveAttribute("data-relation", "none");
  await expect(page.getByTestId("scene-delta")).toContainText("No first involvement in this game");
  await expect(page.locator(".moment-why")).toContainText("cannot be judged for this lane");
  await expect(page.getByTestId("first-involvement-time")).toContainText("—");
  await expect(markers(page).first()).toBeVisible();
  // A game with a real "no": the Hawks' jungler was not there in the first ten minutes.
  await page.getByTestId("scene-back").click();
  await page.locator('.lane-column[data-lane="bot"] .lane-actions .secondary').click();
  await page.locator(".case-select").selectOption("VG-006");
  await expect(page.locator(".moment-why")).toHaveText("The jungler had no involvement recorded in the window.");
  await expect(page.getByTestId("scene-delta")).toHaveAttribute("data-relation", "none");
  await expect(page.getByTestId("go-first")).toHaveAttribute("aria-disabled", "true");
  await expect(page.getByTestId("go-first")).toHaveAttribute("title", "No first involvement to go to");
  await expect(page.locator(".rail-stops li.first")).toHaveCount(0);
  await expect(page.locator(".event").first()).toHaveAttribute("data-relation", "none");
});

test("zooming looks closely at the people of the moment and never moves anyone or invents anyone", async ({ page }) => {
  await openReferenceScene(page);
  await eventRow(page, 258).click();
  const spread = async () => {
    const points = await markers(page).evaluateAll((nodes) =>
      nodes.map((node) => {
        const box = node.querySelector(".face")!.getBoundingClientRect();
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      }),
    );
    let smallest = Infinity;
    for (let i = 0; i < points.length; i += 1) for (let j = i + 1; j < points.length; j += 1) smallest = Math.min(smallest, Math.hypot(points[i]!.x - points[j]!.x, points[i]!.y - points[j]!.y));
    return smallest;
  };
  const recorded = async () => markers(page).evaluateAll((nodes) => nodes.map((node) => `${node.getAttribute("data-side")}:${node.getAttribute("data-position")}:${node.getAttribute("data-x")}:${node.getAttribute("data-y")}`).sort());
  const before = await recorded();
  const closest = await spread();
  await page.getByTestId("zoom-toggle").click();
  await expect(page.locator(".map")).toHaveAttribute("data-zoom", "2.4");
  await expect(page.getByTestId("zoom-toggle")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("map-zoom-note")).toContainText("Zoomed 2.4× on this moment");
  // The same recorded players with the same recorded coordinates; each portrait is inside the map; they are further apart.
  expect(await recorded()).toEqual(before);
  const outside = await page.evaluate(() => {
    const map = document.querySelector('[data-testid="match-map"]')!.getBoundingClientRect();
    return [...document.querySelectorAll('[data-testid="match-map"] .marker .face')].map((face) => face.getBoundingClientRect()).filter((box) => box.left < map.left - 1 || box.right > map.right + 1 || box.top < map.top - 1 || box.bottom > map.bottom + 1).length;
  });
  expect(outside).toBe(0);
  expect(await spread()).toBeGreaterThan(closest);
  // It follows the scene, and goes back to the whole map when asked.
  await eventRow(page, 222).click();
  await expect(page.locator(".map")).toHaveAttribute("data-zoom", "2.4");
  await page.getByTestId("zoom-toggle").click();
  await expect(page.locator(".map")).toHaveAttribute("data-zoom", "1");
  await expect(page.getByTestId("map-zoom-note")).toHaveCount(0);
});

test("the list of players points at the map and is the way to everyone, even when portraits overlap", async ({ page }) => {
  await openReferenceScene(page);
  await eventRow(page, 258).click();
  const chip = page.locator(".roster-chip").first();
  const key = (await chip.getAttribute("data-key"))!;
  await chip.hover();
  await expect(page.locator(`.marker.hl[data-key="${key}"]`)).toHaveCount(1);
  await expect(page.locator(".map")).toHaveClass(/has-highlight/);
  await page.mouse.move(0, 0);
  await expect(page.locator(".marker.hl")).toHaveCount(0);
  // A press keeps the player pointed at; a press again, or another scene, lets go.
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await page.mouse.move(0, 0);
  await expect(page.locator(`.marker.hl[data-key="${key}"]`)).toHaveCount(1);
  await eventRow(page, 222).click();
  await expect(page.locator(".marker.hl")).toHaveCount(0);
  // Every listed player has a name, a position and a state, readable without the picture.
  for (const entry of await page.locator(".roster-chip").all()) {
    await expect(entry).toHaveAttribute("aria-label", /.+, (Top|Jungle|Mid|ADC|Support)/);
  }
  // Keyboard: Tab reaches the list, and focus points at the player.
  await page.locator(".roster-chip").first().focus();
  await expect(page.locator(".marker.hl")).toHaveCount(1);
});

test("the teams, the positions and the judged jungler are told apart by shape and text, not by colour alone", async ({ page }) => {
  await openReferenceScene(page);
  await eventRow(page, 222).click();
  const radius = (selector: string) => page.locator(selector).first().evaluate((node) => getComputedStyle(node).borderTopLeftRadius);
  expect(await radius('[data-testid="match-map"] .marker.own .face')).toBe("50%");
  expect(await radius('[data-testid="match-map"] .marker.opp .face')).not.toBe("50%");
  // Each drawn player carries the position as text, and the judged jungler a star.
  for (const marker of await markers(page).all()) {
    const position = (await marker.getAttribute("data-position"))!;
    await expect(marker.locator(".pos-badge")).toHaveText({ top: "T", jungle: "J", mid: "M", adc: "A", support: "S" }[position]!);
  }
  await expect(markers(page).filter({ has: page.locator(".star") })).toHaveCount(1);
  await expect(markers(page).filter({ has: page.locator(".star") })).toHaveAttribute("data-side", "opponent");
  await expect(markers(page).filter({ has: page.locator(".star") })).toHaveAttribute("data-position", "jungle");
  // The legend on the map says what the shapes are.
  await expect(page.locator(".map-key")).toContainText("Candidates");
  await expect(page.locator(".map-key")).toContainText("Opponent");
  await expect(page.locator(".roster-chip.jungler")).toContainText("Nidalee");
  await expect(page.locator(".roster-chip.jungler .chip-role")).toContainText("★");
});

test("playback starts only when asked, steps a scene at a time, and stops when anything else is chosen", async ({ page }) => {
  await openReferenceScene(page);
  await page.getByRole("button", { name: "▶ Play" }).click();
  await expect(page.locator(".map-clock")).toHaveText("3:05");
  await expect(page.getByRole("button", { name: "Ⅱ Pause" })).toBeVisible();
  await expect(page.locator(".map-clock")).toHaveText("3:25", { timeout: 4000 });
  // Choosing a scene by hand stops it.
  await eventRow(page, 258).click();
  await expect(page.getByRole("button", { name: "▶ Play" })).toBeVisible();
  await page.waitForTimeout(1700);
  await expect(page.locator(".map-clock")).toHaveText("4:18");
  // Another window stops it too, and so does leaving the screen.
  await page.getByRole("button", { name: "▶ Play" }).click();
  await expect(page.locator(".map-clock")).toHaveText("3:05");
  await page.getByRole("button", { name: "First 8 min", exact: true }).click();
  await expect(page.getByRole("button", { name: "▶ Play" })).toBeVisible();
  await page.getByRole("button", { name: "▶ Play" }).click();
  await page.locator('.screen-nav .tab[data-screen="board"]').click();
  await page.locator('.screen-nav .tab[data-screen="scene"]').click();
  await expect(page.getByRole("button", { name: "▶ Play" })).toBeVisible();
  const clockNow = await page.locator(".map-clock").textContent();
  await page.waitForTimeout(1700);
  await expect(page.locator(".map-clock")).toHaveText(clockNow!);
});

test("in Korean the scene says the same things", async ({ page }) => {
  await openReferenceScene(page, "ko");
  await expect(page.getByTestId("scene-delta")).toHaveText("● 첫 개입 시점");
  await eventRow(page, 205).click();
  await expect(page.getByTestId("scene-delta")).toHaveText("◂ 첫 개입 17 초 전");
  await expect(page.getByTestId("go-first")).toHaveText("★ 첫 개입 3:42");
  await page.getByTestId("go-first").click();
  await expect(page.locator(".map-clock")).toHaveText("3:42");
  await eventRow(page, 258).click();
  await expect(page.getByTestId("scene-delta")).toHaveText("▸ 첫 개입 36 초 후");
  await expect(page.getByTestId("zoom-toggle")).toHaveText("이 장면 확대");
  await expect(page.getByTestId("prev-observation")).toHaveText("‹ 직전 관측");
  await expect(page.locator(".roster-chip.jungler")).toContainText("니달리");
  await expect(page.getByTestId("rail-note")).toContainText("간격은 실제 시간에 비례해요");
});

for (const locale of ["en", "ko"] as const) {
  for (const size of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }, { width: 820, height: 1000 }, { width: 390, height: 844 }]) {
    test(`the scene is legible, at least 12px and 4.5:1, in its states, ${locale} ${size.width}x${size.height}`, async ({ page }) => {
      await page.setViewportSize(size);
      await open(page, locale);
      const tag = `${locale} ${size.width}`;
      const check = async (stage: string) => {
        const text = await measureText(page);
        expect(text.filter((run) => run.fontSize < 12), `${tag} ${stage}: text under 12px`).toEqual([]);
        expect(text.filter((run) => run.contrast < 4.5), `${tag} ${stage}: text under 4.5:1`).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${tag} ${stage}: sideways scroll`).toBeLessThanOrEqual(0);
      };
      await page.locator('.lane-column[data-lane="bot"] .lane-actions .primary').click();
      await page.locator('.tile[data-champion="Lulu"]').click();
      await page.getByTestId("open-scene").click();
      await page.getByTestId("moment").waitFor();
      await check("the first involvement");
      await eventRow(page, 205).click();
      await check("before the first involvement");
      await eventRow(page, 258).click();
      await page.getByTestId("zoom-toggle").click();
      await page.locator(".roster-chip").nth(3).hover();
      await check("zoomed, a player pointed at");
      await page.locator('.screen-nav .tab[data-screen="lanes"]').click();
      await page.locator('.lane-column[data-lane="bot"] .candidate[data-slot="1"] .evidence-choice').click();
      await page.locator('.lane-column[data-lane="bot"] .lane-actions .secondary').click();
      await page.getByTestId("moment").waitFor();
      await eventRow(page, 240).click();
      await check("a scene with no recorded position");
    });
  }
}
