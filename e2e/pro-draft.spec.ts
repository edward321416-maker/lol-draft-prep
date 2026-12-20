import { expect, test, type Page } from "@playwright/test";
import { PRO_TURNS, PRO_TURN_COUNT } from "../src/logic/proDraft";
import { PRO_PLAN, measureText, newCursor, openPro, playPro, playProTurn, practiceFirstScreen, type ProPlan } from "./support";

// The pro-order practice: twenty turns in the pro order (bans 1: F S F S F S, picks 1: F S S F F S, bans 2: S F S F, picks 2: S F F S,
// F being the first-pick team), our side and draft order set apart from each other, a champion never used twice, a pick's number apart
// from its lane, and the matchups of the lanes opened on exactly the champions that were put in them.

const setups = [
  { side: "blue", order: "first" },
  { side: "blue", order: "second" },
  { side: "red", order: "first" },
  { side: "red", order: "second" },
] as const;

const picksOf = (page: Page, team: "ours" | "theirs") => page.locator(`[data-testid="pro-picks-${team}"] .pro-pick.filled`);
const bansOf = (page: Page, team: "ours" | "theirs") => page.locator(`[data-testid="pro-bans-${team}"] .pro-ban.filled`);
const cell = (page: Page, turn: number) => page.locator(`[data-testid="pro-strip"] [data-turn="${turn}"]`);
const now = (page: Page) => page.getByTestId("pro-now");
const tile = (page: Page, champion: string) => page.locator(`.pro-chooser .tile[data-champion="${champion}"]`);

test("the practice is one click from the top of the board, and the free review is still there", async ({ page }) => {
  for (const size of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }]) {
    await page.setViewportSize(size);
    await page.goto("/");
    await page.locator('.screen-nav .tab[data-screen="board"]').click();
    const pro = page.getByTestId("mode-pro");
    const box = (await pro.boundingBox())!;
    expect(box.y + box.height, `${size.width}: the way into the practice is on the first screen`).toBeLessThan(size.height / 2);
    await expect(page.getByTestId("mode-free")).toHaveAttribute("aria-pressed", "true");
    await expect(pro).toContainText("20");
  }
  await page.getByTestId("mode-pro").click();
  await expect(page.getByTestId("pro-board")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Practice the pro draft order");
  await expect(page.getByTestId("mode-pro")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("mode-free").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Who fills the Support slot?");
  await expect(page.locator(".board-center")).toBeVisible();
});

test("the practice page ends at the footer: the champion list leaves no blank scroll space below it", async ({ page }) => {
  // The tiles hold visually hidden text (their status and reasons) that is positioned absolutely; the scrolling list has to contain it.
  for (const size of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }]) {
    await page.setViewportSize(size);
    await openPro(page, "en");
    await expect(page.locator(".pro-chooser .tile").first()).toBeVisible();
    const gap = await page.evaluate(() => {
      const footer = document.querySelector(".site-footer")!.getBoundingClientRect();
      return document.documentElement.scrollHeight - (footer.bottom + window.scrollY);
    });
    expect(gap, `${size.width}x${size.height}: blank scroll space below the footer`).toBeLessThanOrEqual(2);
    // The list still scrolls inside its own box.
    const scrolls = await page.locator(".pro-chooser .tiles").evaluate((list) => list.scrollHeight > list.clientHeight);
    expect(scrolls, "the list of champions scrolls inside its box").toBe(true);
  }
});

for (const setup of setups) {
  test(`twenty turns in the pro order with our team on ${setup.side} picking ${setup.order}`, async ({ page }) => {
    await openPro(page, "en", setup);
    const firstTeam = setup.order === "first" ? "ours" : "theirs";
    const cursor = newCursor();
    // The two settings reach the screen separately: the side colours the panels, the draft order says who acts first.
    await expect(page.locator('.pro-team[data-team="ours"]')).toHaveAttribute("data-side", setup.side);
    await expect(page.locator('.pro-team[data-team="theirs"]')).toHaveAttribute("data-side", setup.side === "blue" ? "red" : "blue");
    const blueBox = (await page.locator('.pro-team[data-side="blue"]').boundingBox())!;
    const redBox = (await page.locator('.pro-team[data-side="red"]').boundingBox())!;
    expect(blueBox.x, "the blue team's panel is on the left").toBeLessThan(redBox.x);

    for (const turn of PRO_TURNS) {
      const expectedTeam = (turn.who === "F") === (firstTeam === "ours") ? "ours" : "theirs";
      await expect(now(page), `turn ${turn.index + 1}`).toHaveAttribute("data-turn", String(turn.index + 1));
      await expect(now(page)).toHaveAttribute("data-team", expectedTeam);
      await expect(now(page)).toHaveAttribute("data-kind", turn.kind);
      await expect(cell(page, turn.index + 1)).toHaveAttribute("data-state", "current");
      await expect(cell(page, turn.index + 1)).toHaveAttribute("data-team", expectedTeam);
      await playPro(page, cursor, turn.index + 1);
      await expect(cell(page, turn.index + 1)).toHaveAttribute("data-state", "played");
    }

    await expect(page.getByTestId("pro-board")).toHaveAttribute("data-complete", "true");
    await expect(now(page)).toHaveAttribute("data-complete", "true");
    for (const team of ["ours", "theirs"] as const) {
      await expect(bansOf(page, team)).toHaveCount(5);
      await expect(picksOf(page, team)).toHaveCount(5);
    }
    // The first-pick team has overall picks 1, 4, 5, 8 and 9: the order of choosing, not a lane.
    const numbers = async (team: "ours" | "theirs") => picksOf(page, team).evaluateAll((rows) => rows.map((row) => Number(row.getAttribute("data-pick-number"))));
    const other = firstTeam === "ours" ? "theirs" : "ours";
    expect(await numbers(firstTeam)).toEqual([1, 4, 5, 8, 9]);
    expect(await numbers(other)).toEqual([2, 3, 6, 7, 10]);
    // Nothing more can be played; the confirm button is off and the champion list says the draft is over.
    await expect(page.getByTestId("pro-confirm")).toHaveCount(0);
    await expect(page.getByTestId("pro-undo")).toBeVisible();
    await expect(page.locator(".pro-chooser")).toHaveCount(0);
  });
}

test("a preview plays nothing; only confirm does; undo takes turns back one at a time and frees the champion", async ({ page }) => {
  await openPro(page, "en");
  await tile(page, "Ahri").click();
  await expect(page.getByTestId("pro-preview")).toContainText("Ahri");
  await expect(page.getByTestId("pro-board")).toHaveAttribute("data-played", "0");
  await expect(page.getByTestId("pro-confirm")).toHaveText("Confirm: Cloud9 bans Ahri");
  await page.getByTestId("pro-confirm").click();
  await expect(page.getByTestId("pro-board")).toHaveAttribute("data-played", "1");
  await expect(bansOf(page, "ours")).toHaveCount(1);
  // With no preview, confirm does nothing and says what to do.
  await expect(page.getByTestId("pro-confirm")).toHaveAttribute("aria-disabled", "true");
  await page.getByTestId("pro-confirm").click({ force: true });
  await expect(page.getByTestId("pro-board")).toHaveAttribute("data-played", "1");

  const cursor = newCursor();
  cursor.ban = 1;
  cursor.played = 1;
  await playPro(page, cursor, 3);
  await expect(page.getByTestId("pro-board")).toHaveAttribute("data-played", "3");
  await page.getByTestId("pro-undo").click();
  await expect(page.getByTestId("pro-board")).toHaveAttribute("data-played", "2");
  await expect(now(page)).toHaveAttribute("data-turn", "3");
  // The champion of the turn that was taken back can be chosen again.
  await expect(tile(page, PRO_PLAN.bans[2]!)).toHaveAttribute("data-selectable", "true");
  await page.getByTestId("pro-undo").click();
  await page.getByTestId("pro-undo").click();
  await expect(page.getByTestId("pro-board")).toHaveAttribute("data-played", "0");
  await expect(page.getByTestId("pro-undo")).toHaveAttribute("aria-disabled", "true");
  await page.getByTestId("pro-undo").click({ force: true });
  await expect(page.getByTestId("pro-board")).toHaveAttribute("data-played", "0");
  // After the end, undo reopens the last turn.
  await playPro(page, newCursor(), 20);
  await expect(page.getByTestId("pro-board")).toHaveAttribute("data-complete", "true");
  await page.getByTestId("pro-undo").click();
  await expect(page.getByTestId("pro-board")).toHaveAttribute("data-complete", "false");
  await expect(now(page)).toHaveAttribute("data-turn", "20");
});

test("a champion used once cannot be used again, by either team, and the screen says why", async ({ page }) => {
  await openPro(page, "en");
  await playProTurn(page, "Ahri"); // our ban, turn 1
  await playProTurn(page, "Azir"); // their ban, turn 2
  const ahri = tile(page, "Ahri");
  // The list hides what cannot be chosen; asked for, each says by whom and in which turn.
  await expect(ahri).toHaveCount(0);
  await page.locator(".pro-chooser .check input").check();
  await expect(ahri).toHaveAttribute("aria-disabled", "true");
  await expect(ahri).toHaveAttribute("data-status", "ourBan");
  await expect(ahri).toContainText("Banned by Our team in turn 1");
  await expect(tile(page, "Azir")).toContainText("Banned by The opponent in turn 2");
  await ahri.click({ force: true });
  await expect(page.getByTestId("pro-preview")).toHaveAttribute("data-empty", "true");
  // Not even later as a pick: play on to the first pick and try the other team's ban.
  const cursor = newCursor();
  cursor.ban = 2;
  cursor.played = 2;
  await playPro(page, cursor, 6);
  await page.locator(".pro-chooser .check input").uncheck();
  await expect(tile(page, "Azir")).toHaveCount(0);
  await page.locator(".pro-chooser .check input").check();
  await tile(page, "Azir").click({ force: true });
  await expect(page.getByTestId("pro-preview")).toHaveAttribute("data-empty", "true");
  await expect(page.getByTestId("pro-board")).toHaveAttribute("data-played", "6");
});

test("a turn that is not next is refused with its reason", async ({ page }) => {
  await openPro(page, "en");
  await playProTurn(page, "Ahri");
  await cell(page, 9).locator("button").click({ force: true });
  await expect(page.getByTestId("pro-note")).toHaveText("Turn 9 is not next. Turn 2 is.");
  await cell(page, 1).locator("button").click({ force: true });
  await expect(page.getByTestId("pro-note")).toContainText("Turn 1 is already played");
  await expect(page.getByTestId("pro-board")).toHaveAttribute("data-played", "1");
  // The next turn's own cell clears the message instead of refusing.
  await cell(page, 2).locator("button").click();
  await expect(page.getByTestId("pro-note")).toContainText("Previewing does not play the turn");
});

test("a team that acts twice in a row is shown and said", async ({ page }) => {
  await openPro(page, "en"); // our team picks first: the other team picks 2nd and 3rd overall
  const cursor = newCursor();
  await playPro(page, cursor, 7); // six bans and our first pick
  await expect(now(page)).toHaveAttribute("data-turn", "8");
  await expect(now(page)).toContainText("Harbor Hawks picks 2 times in a row: this is 1 of 2");
  await expect(cell(page, 8)).toHaveClass(/join-after/);
  await expect(cell(page, 9)).toHaveClass(/join-before/);
  await playPro(page, cursor, 8);
  await expect(now(page)).toContainText("this is 2 of 2");
  await expect(now(page)).toContainText("Next: Cloud9 picks");
  // The first picks end alone, and the strip has its four phases with the second bans next.
  await playPro(page, cursor, 12);
  await expect(now(page)).toHaveAttribute("data-turn", "13");
  await expect(now(page)).toContainText("Bans 2");
  await expect(page.locator('[data-testid="pro-strip"] [data-phase="ban2"]')).toBeVisible();
});

test("a pick's number is apart from its lane: the lane is assigned later, and a lane held by another pick is refused", async ({ page }) => {
  await openPro(page, "en");
  const flex: ProPlan = {
    ...PRO_PLAN,
    ours: PRO_PLAN.ours.map(([champion]) => [champion, null]),
    theirs: PRO_PLAN.theirs.map(([champion]) => [champion, null]),
  };
  const cursor = newCursor();
  await playPro(page, cursor, 20, flex);
  const ours = picksOf(page, "ours");
  await expect(ours.first()).toHaveAttribute("data-pick-number", "1");
  const select = (turn: number) => page.getByTestId(`lane-select-ours-${turn}`);
  await expect(select(7)).toHaveValue("");
  await select(7).selectOption("mid");
  await expect(select(7)).toHaveValue("mid");
  // Its number did not change when the lane was set.
  await expect(ours.first()).toHaveAttribute("data-pick-number", "1");
  // Another pick of ours cannot take mid; it is listed, with who holds it.
  await expect(select(10).locator('option[value="mid"]')).toBeDisabled();
  await expect(select(10).locator('option[value="mid"]')).toContainText("Renekton");
  // The other team's picks are free to use it.
  await page.getByTestId("lane-select-theirs-8").selectOption("mid");
  await expect(page.getByTestId("lane-select-theirs-8")).toHaveValue("mid");
  // Letting go of mid frees it.
  await select(7).selectOption("");
  await expect(select(10).locator('option[value="mid"]')).toBeEnabled();
});

test("the position filter only narrows the list: any champion can be picked for any turn, and flex champions are marked", async ({ page }) => {
  await openPro(page, "en");
  await expect(page.locator(".pro-chooser .tile")).toHaveCount(173);
  await page.locator('.pro-chooser .tabs [data-position="mid"]').click();
  const mid = await page.locator(".pro-chooser .tile").count();
  expect(mid).toBeGreaterThan(0);
  expect(mid).toBeLessThan(39);
  // Only a champion that the games play in more than one position is marked Flex; in the virtual games every champion has one position.
  await page.locator('.pro-chooser .tabs [data-position="support"]').click();
  const support = await page.locator(".pro-chooser .tile").evaluateAll((tiles) => tiles.map((entry) => entry.getAttribute("data-champion")));
  expect(support).toContain("Lulu");
  expect(support).not.toContain("Ahri");
  await page.locator('.pro-chooser .tabs [data-position="all"]').click();
  await expect(page.locator(".pro-chooser .tile")).toHaveCount(173);
  expect(await page.locator('.pro-chooser .tile[data-flex="true"]').count()).toBe(0);
  // Search by name in English or Korean narrows too.
  await page.locator("#chooser-search").fill("lee sin");
  await expect(page.locator(".pro-chooser .tile")).toHaveCount(1);
  await page.locator("#chooser-search").fill("카이사");
  await expect(page.locator(".pro-chooser .tile")).toHaveCount(1);
  await page.locator("#chooser-search").fill("");

  // A support champion can be picked into the mid lane even while the filter says "support": the lane is chosen apart.
  const cursor = newCursor();
  await playPro(page, cursor, 6);
  await page.locator('.pro-chooser .tabs [data-position="support"]').click();
  await tile(page, "Lulu").click();
  // The lane of the pick follows the filter until it is set, and can then be set to anything free.
  await expect(page.locator('.pro-lane-choice [data-position="support"]')).toHaveAttribute("aria-pressed", "true");
  await page.locator('.pro-lane-choice [data-position="mid"]').click();
  await expect(page.locator('.pro-lane-choice [data-position="mid"]')).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("pro-confirm").click();
  await expect(page.getByTestId("lane-select-ours-7")).toHaveValue("mid");
  await expect(picksOf(page, "ours").first()).toContainText("Lulu");
});

test("starting over asks first, the draft order asks before it changes under played turns, and the side changes freely", async ({ page }) => {
  await openPro(page, "en");
  await expect(page.getByTestId("reset-pro")).toHaveAttribute("aria-disabled", "true");
  const cursor = newCursor();
  await playPro(page, cursor, 5);
  // The side: no question, nothing is lost.
  await page.getByTestId("side-red").click();
  await expect(page.locator('.pro-team[data-team="ours"]')).toHaveAttribute("data-side", "red");
  await expect(page.getByTestId("pro-board")).toHaveAttribute("data-played", "5");
  // The draft order decides who acts in every turn: it asks, and "keep it" changes nothing.
  await page.getByTestId("order-second").click();
  await expect(page.getByTestId("restart-ask")).toContainText("the 5 turns played are cleared");
  await expect(page.getByTestId("order-first")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("restart-ask").getByRole("button", { name: "Keep it" }).click();
  await expect(page.getByTestId("restart-ask")).toHaveCount(0);
  await expect(page.getByTestId("pro-board")).toHaveAttribute("data-played", "5");
  // Agreeing starts over with the new order, and the side stays.
  await page.getByTestId("order-second").click();
  await page.getByTestId("restart-yes").click();
  await expect(page.getByTestId("pro-board")).toHaveAttribute("data-played", "0");
  await expect(page.getByTestId("order-second")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("side-red")).toHaveAttribute("aria-pressed", "true");
  await expect(now(page)).toHaveAttribute("data-team", "theirs");
  // Start over: asked, cancelled, then done; the settings stay.
  await playPro(page, newCursor(), 3);
  await page.getByTestId("reset-pro").click();
  await expect(page.getByRole("alertdialog", { name: "Clear all 3 turns?" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByTestId("pro-board")).toHaveAttribute("data-played", "3");
  await page.getByTestId("reset-pro").click();
  await page.getByTestId("reset-yes").click();
  await expect(page.getByTestId("pro-board")).toHaveAttribute("data-played", "0");
  await expect(page.getByTestId("order-second")).toHaveAttribute("aria-pressed", "true");
});

test("the practice and the free review each keep their own record, through modes and screens", async ({ page }) => {
  await page.goto("/");
  await page.locator('.lane-column[data-lane="top"] .primary').click();
  await page.getByTestId("confirm-pick").click(); // the free review confirms Renekton
  await expect(page.locator('.pick-row[data-side="ours"][data-position="top"]')).toHaveAttribute("data-status", "confirmed");
  await page.getByTestId("mode-pro").click();
  // The practice starts empty: the free review's pick is not carried over or dressed up as a first pick.
  await expect(page.getByTestId("pro-board")).toHaveAttribute("data-played", "0");
  await expect(picksOf(page, "ours")).toHaveCount(0);
  const cursor = newCursor();
  await playPro(page, cursor, 9);
  await page.locator('.screen-nav .tab[data-screen="lanes"]').click();
  await page.locator('.screen-nav .tab[data-screen="board"]').click();
  await expect(page.getByTestId("pro-board")).toHaveAttribute("data-played", "9");
  await page.getByTestId("mode-free").click();
  await expect(page.locator('.pick-row[data-side="ours"][data-position="top"]')).toHaveAttribute("data-status", "confirmed");
  await page.locator('.screen-nav .tab[data-screen="scene"]').click();
  await page.locator('.screen-nav .tab[data-screen="board"]').click();
  await page.getByTestId("mode-pro").click();
  await expect(page.getByTestId("pro-board")).toHaveAttribute("data-played", "9");
  await expect(bansOf(page, "ours")).toHaveCount(3);
});

test(`the finished draft opens each lane's scene on exactly its two sets and brings the coach back to it`, async ({ page }) => {
  await openPro(page, "en");
  await playPro(page, newCursor(), PRO_TURN_COUNT);
  const bot = page.getByTestId("result-bot");
  await expect(bot).toHaveText("League reference: 1 (opponent's own games: 0)");
  await expect(page.getByTestId("result-top")).toContainText("Opponent's games: 4");
  await expect(page.getByTestId("result-mid")).toContainText("Opponent's games: 3");
  await page.getByTestId("open-combo-bot").click();

  // The scene is the game with Ezreal + Lulu against Lucian + Pyke (Lantern Club against Copperline), not the usual pick's game.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("When the jungler joined the Bot lane");
  await expect(page.getByTestId("combo-badge")).toContainText("Pro-order practice matchup");
  await expect(page.getByTestId("combo-badge")).toContainText("Ezreal · Lulu vs Lucian · Pyke");
  await expect(page.locator(".game-title")).toHaveText("Lantern Club vs Copperline");
  await expect(page.getByTestId("source-tag")).toHaveText("League reference");
  await expect(page.locator(".timeline")).not.toContainText("Delta Drift");
  await expect(page.locator(".combos")).toContainText("Pyke");
  await expect(page.locator(".candidate-switch")).toHaveCount(0);
  // Back: the practice is as it was left.
  await page.getByTestId("scene-back").click();
  await expect(page.getByTestId("pro-board")).toHaveAttribute("data-complete", "true");
  await expect(page.getByTestId("mode-pro")).toHaveAttribute("aria-pressed", "true");
  await expect(bansOf(page, "ours")).toHaveCount(5);
  // Another lane, then the way out to the free review's candidate.
  await page.getByTestId("open-combo-top").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("When the jungler joined the Top lane");
  await expect(page.getByTestId("source-tag")).toHaveText("Opponent's game");
  await page.getByTestId("close-combo").click();
  await expect(page.getByTestId("combo-badge")).toHaveCount(0);
  await expect(page.locator(".candidate-switch")).toBeVisible();
});

test("a lane that is not full, or that no game has played, says so and is not opened as another matchup", async ({ page }) => {
  await openPro(page, "en");
  // Mid: Syndra against Ornn has never been played; top and bot are full; the other lanes are matched.
  const plan: ProPlan = {
    ...PRO_PLAN,
    ours: [["Renekton", "top"], ["Ezreal", "adc"], ["Lulu", "support"], ["Syndra", "mid"], ["Maokai", "jungle"]],
    theirs: [["Gnar", "top"], ["Lucian", "adc"], ["Pyke", "support"], ["Ornn", "mid"], ["Vi", "jungle"]],
  };
  const cursor = newCursor();
  await playPro(page, cursor, 12, plan);
  // Halfway, nothing is matched yet: the lanes are still empty, and each says what it is waiting for.
  await expect(page.getByTestId("result-mid")).toContainText("Give");
  await expect(page.getByTestId("open-combo-mid")).toHaveAttribute("aria-disabled", "true");
  await playPro(page, cursor, 20, plan);
  await expect(page.getByTestId("result-mid")).toHaveText("No game has exactly this matchup (opponent 0 · league reference 0)");
  await expect(page.getByTestId("open-combo-mid")).toHaveAttribute("aria-disabled", "true");
  await page.getByTestId("open-combo-mid").click({ force: true });
  await expect(page.getByTestId("pro-board")).toBeVisible();
  // Freeing a lane makes it incomplete again, and it does not fall back on the opponent's usual pick.
  await page.getByTestId("lane-select-ours-10").selectOption("");
  const lanes = await page.locator(".pro-lane").evaluateAll((items) => items.map((item) => `${item.getAttribute("data-lane")}:${item.getAttribute("data-match")}`));
  expect(lanes.some((entry) => entry.endsWith(":incomplete"))).toBe(true);
  const incomplete = page.locator('.pro-lane[data-match="incomplete"]').first();
  await expect(incomplete.locator(".pro-lane-status")).toContainText("to match this lane");
  await incomplete.locator("button").click({ force: true });
  await expect(page.getByTestId("pro-board")).toBeVisible();
});

test("in Korean the practice reads in Korean and plays the same", async ({ page }) => {
  await openPro(page, "ko", { side: "red", order: "second" });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("프로 순서로 밴픽 연습하기");
  await expect(now(page)).toContainText("Harbor Hawks 밴 차례");
  await expect(page.locator('[data-testid="pro-strip"] [data-phase="ban1"] h3')).toHaveText("1차 밴");
  const cursor = newCursor();
  await playPro(page, cursor, 8);
  await expect(now(page)).toContainText("연속으로 2번 골라요");
  await playPro(page, cursor, 20);
  await expect(page.getByTestId("result-bot")).toContainText("리그 참고 1세트");
  await page.getByTestId("open-combo-bot").click();
  await expect(page.getByTestId("combo-badge")).toContainText("프로 순서 연습 조합");
});

for (const locale of ["en", "ko"] as const) {
  for (const size of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }, { width: 820, height: 1000 }, { width: 390, height: 844 }]) {
    test(`the practice is legible, at least 12px and 4.5:1, from the empty start to the finished draft, ${locale} ${size.width}x${size.height}`, async ({ page }) => {
      await page.setViewportSize(size);
      await openPro(page, locale);
      const tag = `${locale} ${size.width}`;
      const check = async (stage: string) => {
        const text = await measureText(page);
        expect(text.filter((run) => run.fontSize < 12), `${tag} ${stage}: text under 12px`).toEqual([]);
        expect(text.filter((run) => run.contrast < 4.5), `${tag} ${stage}: text under 4.5:1`).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${tag} ${stage}: sideways scroll`).toBeLessThanOrEqual(0);
      };
      await check("empty start");
      const cursor = newCursor();
      await playPro(page, cursor, 8);
      await tile(page, "Ahri").click();
      await check("a run of picks with a preview");
      await page.locator(".pro-chooser .check input").check();
      await check("refused champions listed");
      await playPro(page, cursor, 20);
      await check("finished");
    });
  }
}

for (const locale of ["ko", "en"] as const) {
  for (const size of [{ width: 1280, height: 720 }, { width: 1440, height: 900 }]) {
    for (const setup of [{ side: "red", order: "first" }, { side: "blue", order: "second" }] as const) {
      test(`the practice shows the acting team, the preview and confirm, the search and the first row of champions together on the first screen, ${locale} ${size.width}x${size.height} ${setup.side} ${setup.order}`, async ({ page }) => {
        await page.setViewportSize(size);
        await openPro(page, locale, setup);
        await practiceFirstScreen(page);
      });
    }
  }
}
