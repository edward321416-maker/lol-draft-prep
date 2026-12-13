import { expect, test, type Page } from "@playwright/test";
import { fixtureGames } from "../src/data/fixtures/games";
import { RIOT_NOTICE } from "../src/legal";
import { MEMO_STORAGE_KEY } from "../src/memo/storage";

// The three screens in English: the lane comparison (where the app opens), the ban-pick board, the match scene.
// Korean has its own, shorter flow (flow-ko.spec.ts); the sizes and the text checks are in screen.spec.ts.

const columns = (page: Page) => page.locator(".lane-column");
const openBoard = async (page: Page, lane: "top" | "mid" | "bot") => {
  await page.locator(`.lane-column[data-lane="${lane}"] .primary`).click();
  await expect(page.getByTestId("board")).toBeVisible();
};
const ours = (page: Page, position: string) => page.locator(`.pick-row[data-side="ours"][data-position="${position}"]`);
const theirs = (page: Page, position: string) => page.locator(`.pick-row[data-side="theirs"][data-position="${position}"]`);
const tile = (page: Page, champion: string) => page.locator(`.tile[data-champion="${champion}"]`);
const confirm = (page: Page) => page.getByTestId("confirm-pick");
const meta = (page: Page) => page.getByTestId("page-meta");
const tab = (page: Page, screen: "lanes" | "board" | "scene") => page.locator(`.screen-nav .tab[data-screen="${screen}"]`);

test("lane compare opens first with portraits, both candidates per lane, 8/10 minutes and the folded details", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Which lane does their jungler visit most?" })).toBeVisible();
  await expect(tab(page, "lanes")).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("Virtual data")).toBeVisible();
  await expect(page.getByRole("contentinfo")).toContainText(RIOT_NOTICE);
  // The source of the images and the disclaimer are one click away, and say which version and whose rights.
  await page.getByText("Screen scope and image sources").click();
  await expect(page.getByRole("contentinfo")).toContainText("Data Dragon 16.20.1");
  await expect(page.getByRole("contentinfo")).toContainText("the rights belong to Riot Games");

  // Another opponent first, then the Hawks.
  const opponent = page.getByLabel("Opponent", { exact: true });
  await opponent.selectOption({ label: "Delta Drift · Harbor League" });
  await expect(opponent).toHaveValue("delta-drift");
  await opponent.selectOption({ label: "Harbor Hawks · Harbor League" });
  await expect(opponent).toHaveValue("harbor-hawks");

  // Three lanes side by side: fixed order, equal height, both candidates of each lane in view, every champion with a portrait.
  const lanes = columns(page);
  await expect(lanes).toHaveCount(3);
  await expect(lanes.nth(0)).toContainText("Top");
  await expect(lanes.nth(1)).toContainText("Mid");
  await expect(lanes.nth(2)).toContainText("Bot");
  const heights = await lanes.evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().height)));
  expect(new Set(heights).size).toBe(1);
  for (const lane of ["top", "mid", "bot"]) {
    await expect(page.locator(`.lane-column[data-lane="${lane}"] .face[data-portrait="yes"]`).first()).toBeVisible();
  }
  const card = (lane: number, slot: number) => lanes.nth(lane).locator(".candidate").nth(slot);
  await expect(card(0, 0)).toContainText("Renekton");
  await expect(card(0, 0)).toContainText("1 / 3");
  await expect(card(0, 0)).toContainText("their jungler came");
  await expect(card(0, 0)).toContainText("Harbor Hawks games with this exact matchup");
  await expect(card(1, 0)).toContainText("Ahri");
  await expect(card(1, 0)).toContainText("2 / 2");
  await expect(card(2, 0)).toContainText("Braum");
  await expect(card(2, 0)).toContainText("2 / 3");
  await expect(card(2, 1)).toContainText("Karma");

  // The 10-minute window is the default; the opponent's pressure sits next to the league's.
  const tenMinutes = page.getByRole("button", { name: "First 10 min", exact: true });
  const eightMinutes = page.getByRole("button", { name: "First 8 min", exact: true });
  await expect(tenMinutes).toHaveAttribute("aria-pressed", "true");
  const pressure = (lane: number) => lanes.nth(lane).getByTestId("lane-pressure");
  await expect(pressure(0)).toContainText("Jungler pressure 3 / 6 games");
  await expect(pressure(1)).toContainText("Jungler pressure 2 / 6 games");
  await expect(pressure(2)).toContainText("Jungler pressure 4 / 7 games");
  await expect(pressure(2)).toContainText("league 35%");
  await expect(page.getByTestId("usual-pick-bot")).toContainText("Usual pick Lucian · Nami · 7 of 9 games");
  await expect(page.getByTestId("usual-pick-top")).toContainText("Usual pick Gnar · 8 of 9 games · next: Jax 1");

  // 8 minutes refreshes every number that depends on the window, and not the gold lead.
  const sharedLead = page.getByTestId("lead-bot-shared");
  const leadBefore = await sharedLead.innerText();
  await eightMinutes.click();
  await expect(eightMinutes).toHaveAttribute("aria-pressed", "true");
  await expect(pressure(0)).toContainText("Jungler pressure 2 / 7 games");
  await expect(pressure(2)).toContainText("Jungler pressure 3 / 8 games");
  await expect(card(2, 1)).toContainText("1 / 2");
  expect(await sharedLead.innerText()).toBe(leadBefore);
  await tenMinutes.click();
  await expect(card(2, 1)).toContainText("2 / 2");

  // The gold lead is a control group: few games muted, one shared row for the same ADC, no edge across different game sets.
  const topLead = page.getByTestId("lead-top-0");
  await expect(lanes.nth(0).locator(".leads-title")).toHaveText("Gold lead at 10:00 · control group");
  await expect(topLead).toContainText("3 games by any team · all leagues");
  await expect(topLead).toHaveClass(/muted/);
  await expect(lanes.nth(0).getByTestId("edge-line")).toContainText("Fewer than five games");
  await expect(sharedLead).toContainText("Ezreal vs Lucian");
  await expect(sharedLead).toContainText("+17");
  await expect(sharedLead).toContainText("10 games by any team · Harbor League");
  await expect(lanes.nth(2).locator(".lead-row")).toHaveCount(1);
  await expect(page.getByTestId("lead-bot-0")).toHaveCount(0);
  await expect(lanes.nth(2).getByTestId("edge-line")).toContainText("same ADC");

  // The intervals and the 15:00 values stay folded until asked for, for every lane at once.
  await expect(page.locator(".lead-row-detail")).toHaveCount(0);
  await expect(lanes.nth(0).locator(".pressure-interval")).toHaveCount(0);
  await page.getByRole("button", { name: "Show intervals and 15:00", exact: true }).click();
  await expect(sharedLead.locator(".lead-row-detail")).toContainText("At 15:00");
  await expect(lanes.nth(0).locator(".pressure-interval")).toContainText("95%");
  await page.getByRole("button", { name: "Hide intervals and 15:00", exact: true }).click();
  await expect(page.locator(".lead-row-detail")).toHaveCount(0);

  // Holding the support instead of the ADC changes which slot the board reviews.
  await lanes.nth(2).getByRole("button", { name: "Support", exact: true }).click();
  await openBoard(page, "bot");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Who fills the ADC slot?");
});

test("a champion whose portrait fails to load keeps its name, role and text", async ({ page }) => {
  // All 39 champions have a portrait now; refuse Hecarim's file the way a broken link would, and the face falls back to text.
  await page.route("**/assets/Hecarim-*.png", (route) => route.abort());
  await page.goto("/");
  await openBoard(page, "bot");
  await ours(page, "jungle").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Who fills the Jungle slot?");
  await tile(page, "Hecarim").click();
  const row = ours(page, "jungle");
  await expect(row).toContainText("Hecarim");
  await expect(row).toContainText("Jungle");
  await expect(row.locator(".face")).toHaveAttribute("data-portrait", "no");
  await expect(row.locator(".face-text")).toHaveText("He");
  await expect(tile(page, "Hecarim").locator(".face")).toHaveAttribute("data-portrait", "no");
  await expect(tile(page, "Maokai").locator(".face")).toHaveAttribute("data-portrait", "yes");
});

test("board: opening it from a lane keeps the lane's two candidates and numbers; previewing never changes a pick or a ban", async ({
  page,
}) => {
  await page.goto("/");
  const laneCard = (slot: number) => columns(page).nth(2).locator(".candidate").nth(slot);
  await openBoard(page, "bot");
  await expect(tab(page, "board")).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Who fills the Support slot?");
  await expect(meta(page)).toContainText("0 of 5 picks confirmed");

  // Our side has five open slots with the support under review; the opponent's side is its usual picks, from the same data.
  await expect(ours(page, "support")).toHaveAttribute("data-status", "reviewing");
  await expect(ours(page, "support")).toContainText("Braum");
  for (const [position, name] of [["top", "Gnar"], ["jungle", "Vi"], ["mid", "Taliyah"], ["adc", "Lucian"], ["support", "Nami"]] as const) {
    await expect(theirs(page, position)).toContainText(name);
    await expect(theirs(page, position)).toHaveAttribute("data-status", "baseline");
  }

  // The two candidate cards carry the same counts the lane compare showed.
  const cards = page.locator(".cand-card");
  await expect(cards.nth(0)).toContainText("Braum");
  await expect(cards.nth(0)).toContainText("2 / 3");
  await expect(cards.nth(1)).toContainText("Karma");
  await expect(cards.nth(1)).toContainText("2 / 2");
  await expect(page.getByTestId("board-summary")).toHaveAttribute("data-scope", "opponent");
  await expect(page.getByTestId("board-summary")).toContainText("The jungler came in 2 of 3 judgeable games");

  // Previewing candidate B changes the previewed champion only.
  await cards.nth(1).click();
  await expect(cards.nth(1)).toHaveAttribute("aria-pressed", "true");
  await expect(ours(page, "support")).toContainText("Karma");
  await expect(ours(page, "support")).toHaveAttribute("data-status", "reviewing");
  await expect(meta(page)).toContainText("0 of 5 picks confirmed");
  await expect(confirm(page)).toHaveText("Confirm Karma as Support");

  // Confirming makes it a pick; previewing A afterwards leaves the pick where it was.
  await confirm(page).click();
  await expect(ours(page, "support")).toHaveAttribute("data-status", "confirmed");
  await expect(ours(page, "support")).toContainText("Confirmed · 1st");
  await expect(meta(page)).toContainText("1 of 5 picks confirmed");
  await expect(confirm(page)).toContainText("Karma is confirmed");
  await cards.nth(0).click();
  await expect(ours(page, "support")).toHaveAttribute("data-status", "reviewing");
  await expect(ours(page, "support")).toContainText("Braum");
  await expect(ours(page, "support")).toContainText("Confirmed: Karma");
  await expect(meta(page)).toContainText("1 of 5 picks confirmed");
  await expect(confirm(page)).toHaveText("Confirm Braum as Support");

  // The same candidates and the same active one are what the lane compare shows when going back.
  await page.getByRole("button", { name: "Compare the three lanes →" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Which lane does their jungler visit most?");
  await expect(laneCard(0)).toContainText("Braum");
  await expect(laneCard(0)).toHaveClass(/active/);
  await expect(laneCard(1)).toContainText("Karma");
  await tab(page, "board").click();
  await expect(ours(page, "support")).toContainText("Confirmed: Karma");
});

test("board: a champion cannot be picked or banned twice, every refusal says why, and undo and release take changes back", async ({
  page,
}) => {
  await page.goto("/");
  await openBoard(page, "bot");
  const bansOurs = page.getByTestId("bans-ours");
  const bansTheirs = page.getByTestId("bans-theirs");

  // Ban Lulu for us: she disappears from the candidates, and shows up again with her reason when asked for.
  await page.getByRole("button", { name: "Our ban", exact: true }).click();
  await expect(page.getByTestId("chooser").getByRole("button", { name: "All", exact: true })).toHaveAttribute("aria-pressed", "true");
  await tile(page, "Lulu").click();
  await expect(bansOurs.locator(".ban-slot.filled")).toHaveCount(1);
  await expect(bansOurs).toContainText("1 / 5 bans");
  await page.getByRole("button", { name: "Candidate", exact: true }).click();
  await expect(tile(page, "Lulu")).toHaveCount(0);
  await page.getByLabel("Also show champions that cannot be chosen").check();
  await expect(tile(page, "Lulu")).toHaveAttribute("data-status", "ourBan");
  await expect(tile(page, "Lulu")).toHaveAttribute("aria-disabled", "true");
  await expect(tile(page, "Lulu")).toContainText("Banned by us");
  await expect(tile(page, "Nami")).toHaveAttribute("data-status", "theirPick");
  await expect(tile(page, "Nami")).toContainText("The opponent plays it (Support)");
  // A click on a refused champion does nothing (forced: the tile says it is disabled, a user can still press it).
  await tile(page, "Lulu").click({ force: true });
  await tile(page, "Nami").click({ force: true });
  await expect(ours(page, "support")).toContainText("Braum");
  await expect(page.locator('.cand-card[data-slot="0"]')).toContainText("Braum");

  // The same champion cannot be banned by the other team, and one of ours cannot be banned either.
  await confirm(page).click();
  await page.getByRole("button", { name: "Their ban", exact: true }).click();
  await expect(tile(page, "Lulu")).toHaveAttribute("data-status", "ourBan");
  await expect(tile(page, "Braum")).toHaveAttribute("data-status", "ourPick");
  await expect(tile(page, "Braum")).toContainText("Already our Support pick");
  await tile(page, "Lulu").click({ force: true });
  await expect(bansTheirs.locator(".ban-slot.filled")).toHaveCount(0);
  await tile(page, "Thresh").click();
  await expect(bansTheirs.locator(".ban-slot.filled")).toHaveCount(1);

  // Five bans fill a team; the sixth is refused with the reason.
  await page.getByRole("button", { name: "Our ban", exact: true }).click();
  for (const champion of ["Ahri", "Azir", "Orianna", "Syndra"]) await tile(page, champion).click();
  await expect(bansOurs).toContainText("5 / 5 bans");
  await expect(tile(page, "Poppy")).toHaveAttribute("data-status", "banFull");
  await expect(tile(page, "Poppy")).toContainText("Our team already has all five bans");

  // Undo takes changes back one by one, newest first. The history so far: ban Lulu, confirm Braum, their ban Thresh, then four bans of ours.
  const undo = page.getByTestId("undo-draft");
  for (let i = 0; i < 5; i += 1) await undo.click(); // the four bans of ours, then their ban of Thresh
  await expect(bansOurs).toContainText("1 / 5 bans");
  await expect(bansTheirs).toContainText("0 / 5 bans");
  await expect(ours(page, "support")).toHaveAttribute("data-status", "confirmed");
  await undo.click(); // the confirmation of Braum
  await expect(ours(page, "support")).not.toHaveAttribute("data-status", "confirmed");
  await expect(bansOurs).toContainText("1 / 5 bans");
  await undo.click(); // the ban of Lulu, the oldest change
  await expect(bansOurs).toContainText("0 / 5 bans");
  await expect(undo).toHaveAttribute("aria-disabled", "true");

  // Release: a confirmed pick can be taken back from its row, and undone.
  await confirm(page).click();
  await expect(ours(page, "support")).toHaveAttribute("data-status", "confirmed");
  await page.getByRole("button", { name: "Release the pick: Braum" }).click();
  await expect(ours(page, "support")).not.toHaveAttribute("data-status", "confirmed");
  await undo.click();
  await expect(ours(page, "support")).toHaveAttribute("data-status", "confirmed");

  // A removed ban can be undone too.
  await bansOurs.locator(".ban-slot.empty").first().click(); // opens the ban mode on our side
  await tile(page, "Rell").click();
  await bansOurs.getByRole("button", { name: "Remove the ban: Rell" }).click();
  await expect(bansOurs).toContainText("0 / 5 bans");
  await undo.click();
  await expect(bansOurs).toContainText("1 / 5 bans");
});

test("board: a candidate banned or already played cannot be confirmed, and the reason is on the board", async ({ page }) => {
  await page.goto("/");
  await openBoard(page, "bot");
  await page.getByRole("button", { name: "Our ban", exact: true }).click();
  await tile(page, "Karma").click();
  await page.getByRole("button", { name: "Candidate", exact: true }).click();
  // Candidate B is Karma, who is banned now: previewing her cannot be confirmed.
  await page.locator('.cand-card[data-slot="1"]').click();
  await expect(confirm(page)).toHaveAttribute("aria-disabled", "true");
  await expect(page.getByTestId("confirm-note")).toContainText("Cannot confirm: Banned by us");
  await confirm(page).click({ force: true });
  await expect(ours(page, "support")).not.toHaveAttribute("data-status", "confirmed");
  await expect(meta(page)).toContainText("0 of 5 picks confirmed");
});

test("board: position tabs, a search in English and Korean, and the other positions' slots", async ({ page }) => {
  await page.goto("/");
  await openBoard(page, "bot");
  const chooser = page.getByTestId("chooser");
  await chooser.getByRole("button", { name: "ADC", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Who fills the ADC slot?");
  await expect(ours(page, "adc")).toHaveClass(/current/);
  await expect(tile(page, "Ezreal")).toBeVisible();
  await expect(tile(page, "Braum")).toHaveCount(0);
  await page.locator("#chooser-search").fill("ez");
  await expect(chooser.locator(".tile")).toHaveCount(1);
  await page.locator("#chooser-search").fill("이즈");
  await expect(chooser.locator(".tile")).toHaveCount(1);
  await expect(tile(page, "Ezreal")).toBeVisible();
  await page.locator("#chooser-search").fill("zzz");
  await expect(chooser).toContainText("No champion matches.");
  await page.locator("#chooser-search").fill("");

  // Confirm an ADC, then the support slot holds that ADC for its comparison.
  await tile(page, "Kai'Sa").click();
  await confirm(page).click();
  await expect(ours(page, "adc")).toHaveAttribute("data-status", "confirmed");
  await ours(page, "support").locator(".pick-main").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Who fills the Support slot?");
  await expect(page.locator(".vsline").first()).toContainText("Kai'Sa");
  await expect(page.locator(".set-names").first()).toContainText("Kai'Sa · ");
});

test("board to Match Scene with a League reference, a scene picked, a memo saved, and the way back with everything kept", async ({
  page,
}) => {
  await page.goto("/");
  await openBoard(page, "bot");
  const cards = page.locator(".cand-card");

  // Candidate A becomes Lulu, whom the opponent never faced: its own count is 0 and the League reference is kept apart.
  await page.locator("#chooser-search").fill("lul");
  await tile(page, "Lulu").click();
  await expect(cards.nth(0)).toContainText("Lulu");
  await expect(cards.nth(0)).toContainText("0 opponent games");
  await expect(cards.nth(0)).toContainText("League reference: 2");
  const summary = page.getByTestId("board-summary");
  await expect(summary).toHaveAttribute("data-scope", "league");
  await expect(summary).toContainText("League reference");
  await expect(summary).toContainText("they are not added to the opponent's numbers");
  await expect(page.getByTestId("first-involvement")).toHaveText("Nidalee first involved 3:42");

  // Draft state to be kept: a pick elsewhere, a ban, the search text.
  await page.getByRole("button", { name: "Our ban", exact: true }).click();
  await page.locator("#chooser-search").fill("");
  await page.getByLabel("Also show champions that cannot be chosen").check();
  await tile(page, "Gnar").click({ force: true }); // refused: the opponent's pick
  await expect(page.getByTestId("bans-ours")).toContainText("0 / 5 bans");
  await tile(page, "Jax").click();
  await page.getByRole("button", { name: "Candidate", exact: true }).click();
  await page.locator("#chooser-search").fill("lul");
  await expect(page.getByTestId("bans-ours")).toContainText("1 / 5 bans");

  // Open the scene: the League reference game, its source and its numbers are labelled as another team's.
  await page.getByTestId("open-scene").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("When the jungler joined the Bot lane");
  await expect(tab(page, "scene")).toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("source-tag")).toHaveText("League reference");
  await expect(page.locator(".game-title")).toHaveText("Delta Drift vs Lantern Club");
  await expect(page.getByTestId("league-reference")).toHaveText("League reference · Delta Drift vs Lantern Club · Patch 26.19");
  await expect(page.locator(".source-count")).toHaveText("Harbor Hawks: 0 games · reference 2");
  await expect(page.locator(".timeline")).toHaveAttribute("data-scope", "league");
  await expect(page.locator(".case-select option:checked")).toContainText("League reference · Delta Drift vs Lantern Club");
  await expect(page.locator(".case-select option:checked")).toContainText("Jungler first involved 3:42");

  // The first involvement is a fact of the game (3:42); the current scene is a choice (it starts there and can move).
  const firstInvolvement = page.getByTestId("first-involvement-time");
  await expect(firstInvolvement).toContainText("3:42");
  await expect(page.locator(".map-clock")).toHaveText("3:42");
  const vg11 = fixtureGames.find((game) => game.gameId === "VG-011")!;
  const observed = (t: number) => {
    const event = vg11.earlyEvents.find((entry) => entry.lane === "bot" && entry.t === t)!;
    return event.positions.status === "observed" ? event.positions.players.length : 0;
  };
  const markers = page.locator('[data-testid="match-map"] .marker');
  await page.locator('.event[data-time="205"]').click(); // 3:25: the jungler moves; the others recorded are drawn dimmed
  await expect(page.locator(".map-clock")).toHaveText("3:25");
  await expect(markers).toHaveCount(observed(205));
  const inEvent = page.locator('[data-testid="match-map"] .marker[data-in-event="true"]');
  await expect(inEvent).toHaveCount(1);
  await expect(inEvent).toHaveAttribute("data-position", "jungle");
  await expect(inEvent).toHaveAttribute("data-side", "opponent");
  await page.locator('.event[data-time="258"]').click(); // 4:18
  await expect(page.locator(".map-clock")).toHaveText("4:18");
  await expect(page.locator(".map-badge")).toContainText("Current scene");
  await expect(firstInvolvement).toContainText("3:42");
  await expect(markers).toHaveCount(observed(258));
  // Each portrait sits at its recorded place: the map shows the recorded coordinates, nothing in between.
  for (const marker of await markers.all()) {
    expect(Number(await marker.getAttribute("data-x"))).toBeGreaterThanOrEqual(0);
    expect(Number(await marker.getAttribute("data-y"))).toBeLessThanOrEqual(1);
  }
  await expect(page.locator('[data-testid="match-map"] [data-position="jungle"][data-side="opponent"]')).toHaveCount(1);

  // The memo is saved with the game, the source and the scene, on the 10-minute window.
  const memoText = "Lulu answers the river fight: keep the jungler off the first back.";
  await page.getByLabel("Bot draft memo").fill(memoText);
  await expect(page.getByTestId("memo-attached")).toContainText("League reference");
  await expect(page.getByTestId("memo-attached")).toContainText("Delta Drift vs Lantern Club · Patch 26.19 · Game 1 · scene 4:18");
  await page.getByRole("button", { name: "Save memo" }).click();
  const memo = page.getByRole("listitem", { name: "Memo: Harbor Hawks, Bot" });
  await expect(memo).toContainText("Ezreal · Lulu vs Lucian · Nami");
  await expect(memo).toContainText("League reference");
  await expect(memo).toContainText("Delta Drift vs Lantern Club · Patch 26.19 · Game 1 · scene 4:18");
  const stored = await page.evaluate((key) => window.localStorage.getItem(key), MEMO_STORAGE_KEY);
  expect(stored).toContain("Lulu answers the river fight");

  // Back to the board: the candidates, picks, bans, filter and the opened scene are as they were left.
  await page.getByTestId("scene-back").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Who fills the Support slot?");
  await expect(cards.nth(0)).toContainText("Lulu");
  await expect(cards.nth(0)).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("bans-ours")).toContainText("1 / 5 bans");
  await expect(page.locator("#chooser-search")).toHaveValue("lul");
  await expect(page.getByLabel("Also show champions that cannot be chosen")).toBeChecked();
  await page.getByTestId("open-scene").click();
  await expect(page.locator(".map-clock")).toHaveText("4:18");

  // Reopen the memo after the window, the candidate and the screen all changed: it brings everything of the evidence back.
  await tab(page, "lanes").click();
  await page.getByRole("button", { name: "First 8 min", exact: true }).click();
  await columns(page).nth(2).locator(".candidate").nth(1).locator("select").selectOption("Thresh");
  await tab(page, "scene").click();
  await page.getByRole("button", { name: "Reopen" }).click();
  await expect(page.getByRole("button", { name: "First 10 min", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".map-clock")).toHaveText("4:18");
  await expect(page.getByTestId("league-reference")).toHaveText("League reference · Delta Drift vs Lantern Club · Patch 26.19");
  await expect(page.getByRole("heading", { name: "Match scene" })).toBeFocused();
  // Reopening only reads: what is stored is exactly what was saved.
  expect(await page.evaluate((key) => window.localStorage.getItem(key), MEMO_STORAGE_KEY)).toBe(stored);

  // The picks and bans of the board survived all of it, and survive a reload only as far as the memo goes (they are not a memo).
  await tab(page, "board").click();
  await expect(page.getByTestId("bans-ours")).toContainText("1 / 5 bans");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Which lane does their jungler visit most?");
  await tab(page, "scene").click();
  await expect(page.getByRole("listitem", { name: "Memo: Harbor Hawks, Bot" })).toBeVisible();
  await page.getByRole("button", { name: "Reopen" }).click();
  await expect(page.locator(".map-clock")).toHaveText("4:18");
  expect(await page.evaluate((key) => window.localStorage.getItem(key), MEMO_STORAGE_KEY)).toBe(stored);
});

test("the opponent's own game is labelled as such, apart from the League reference", async ({ page }) => {
  await page.goto("/");
  await openBoard(page, "bot");
  await expect(page.getByTestId("board-summary")).toHaveAttribute("data-scope", "opponent");
  await page.getByTestId("open-scene").click();
  await expect(page.getByTestId("source-tag")).toHaveText("Opponent's game");
  await expect(page.locator(".source-count")).toHaveText("Opponent 3 judgeable");
  await expect(page.getByTestId("league-reference")).toHaveCount(0);
  await expect(page.locator(".timeline")).toHaveAttribute("data-scope", "opponent");
  await expect(page.getByTestId("memo-attached")).not.toContainText("League reference");
});

test("another lane keeps its own candidates, and picks made in one lane stay when moving to another", async ({ page }) => {
  await page.goto("/");
  await openBoard(page, "top");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Who fills the Top slot?");
  await expect(page.locator(".board-center h2")).toHaveText("Top combination");
  const cards = page.locator(".cand-card");
  await expect(cards.nth(0)).toContainText("Renekton");
  await expect(cards.nth(0)).toContainText("1 / 3");
  await expect(cards.nth(1)).toContainText("Rumble");
  await expect(cards.nth(1)).toContainText("1 / 1");
  await confirm(page).click();
  await expect(ours(page, "top")).toHaveAttribute("data-status", "confirmed");

  // Moving to the mid slot from the board selects the mid lane and its candidates.
  await ours(page, "mid").locator(".pick-main").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Who fills the Mid slot?");
  await expect(cards.nth(0)).toContainText("Ahri");
  await expect(cards.nth(0)).toContainText("2 / 2");
  await confirm(page).click();
  await expect(meta(page)).toContainText("2 of 5 picks confirmed");
  await expect(ours(page, "top")).toHaveAttribute("data-status", "confirmed");

  // Back to the lane compare and into the top lane's scene: the lane follows the button.
  await tab(page, "lanes").click();
  await page.locator('.lane-column[data-lane="top"] .secondary').click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("When the jungler joined the Top lane");
  await expect(page.getByTestId("scene-back")).toHaveText("Back to the lane compare");
  await page.getByTestId("scene-back").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Which lane does their jungler visit most?");
  await tab(page, "board").click();
  await expect(ours(page, "top")).toHaveAttribute("data-status", "confirmed");
  await expect(ours(page, "mid")).toHaveAttribute("data-status", "confirmed");
});

test("with no data for a candidate the board and the scene say so, and nothing is made up", async ({ page }) => {
  await page.goto("/");
  await openBoard(page, "bot");
  await tile(page, "Rell").click();
  await expect(page.locator('.cand-card[data-slot="0"]')).toContainText("Rell");
  await expect(page.locator('.cand-card[data-slot="0"]')).toContainText("0 opponent games");
  await expect(page.locator('.cand-card[data-slot="0"]')).toContainText("No league reference");
  await expect(page.getByTestId("board-summary")).toHaveAttribute("data-scope", "none");
  await expect(page.getByTestId("board-summary")).toContainText("No game with this matchup in the opponent's league either.");
  await expect(page.getByTestId("open-scene")).toHaveCount(0);
  await tab(page, "scene").click();
  await expect(page.locator(".empty-state")).toContainText("No game in the opponent's league has this exact matchup");
  await expect(page.getByTestId("memo-attached")).toContainText("No evidence game is open");
  await expect(page.locator(".map")).toHaveCount(0);
});

test("8 and 10 minutes on the board and the scene change the counts, the games and the scenes together", async ({ page }) => {
  await page.goto("/");
  await openBoard(page, "bot");
  const cards = page.locator(".cand-card");
  await expect(cards.nth(1)).toContainText("2 / 2");
  await expect(page.getByTestId("board-summary")).toContainText("The jungler came in 2 of 3 judgeable games");
  await expect(page.locator(".window-tag")).toHaveText("Jungler in first 10 min");
  await page.getByRole("button", { name: "First 8 min", exact: true }).click();
  await expect(cards.nth(1)).toContainText("1 / 2");
  await expect(page.locator(".window-tag")).toHaveText("Jungler in first 8 min");
  await expect(meta(page)).toContainText("first 8 min");
  await tab(page, "scene").click();
  await expect(page.locator(".page-meta")).toContainText("first 8 min");
  await page.getByRole("button", { name: "First 10 min", exact: true }).click();
  await expect(page.locator(".page-meta")).toContainText("first 10 min");
  await tab(page, "board").click();
  await expect(cards.nth(1)).toContainText("2 / 2");
});

test("everything on the board and the scene works from the keyboard, and each screen starts at its heading", async ({ page }) => {
  await page.goto("/");
  await page.locator('.lane-column[data-lane="bot"] .primary').focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Who fills the Support slot?");

  // Candidate B by keyboard, then a champion from the chooser, then confirm.
  await page.locator('.cand-card[data-slot="1"]').focus();
  await page.keyboard.press("Enter");
  await expect(page.locator('.cand-card[data-slot="1"]')).toHaveAttribute("aria-pressed", "true");
  await tile(page, "Thresh").focus();
  await page.keyboard.press("Enter");
  await expect(ours(page, "support")).toContainText("Thresh");
  await confirm(page).focus();
  await page.keyboard.press("Space");
  await expect(ours(page, "support")).toHaveAttribute("data-status", "confirmed");
  await expect(meta(page)).toContainText("1 of 5 picks confirmed");

  // A refused champion can be reached with the keyboard and says why, but a key press changes nothing.
  await page.getByLabel("Also show champions that cannot be chosen").focus();
  await page.keyboard.press("Space");
  await tile(page, "Nami").focus();
  await expect(tile(page, "Nami")).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Enter");
  await expect(ours(page, "support")).toContainText("Thresh");

  // The tabs: Enter opens a screen and puts the focus on its heading. Look at candidate A (Braum), who has games, first.
  await tab(page, "board").focus();
  await page.locator('.cand-card[data-slot="0"]').focus();
  await page.keyboard.press("Enter");
  await tab(page, "scene").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await page.getByRole("slider", { name: "Scene" }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("slider", { name: "Scene" })).toBeFocused();
  await page.getByTestId("scene-back").focus();
  await page.keyboard.press("Enter");
  // The scene was opened from the board, so "back" leads to the board, with its pick still confirmed (candidate A is previewed).
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Who fills the Support slot?");
  await expect(ours(page, "support")).toContainText("Confirmed: Thresh");
  await expect(meta(page)).toContainText("1 of 5 picks confirmed");
});

test("the scene plays and steps through its moments", async ({ page }) => {
  await page.goto("/");
  await openBoard(page, "bot");
  await page.getByTestId("open-scene").click();
  const scenes = page.getByRole("group", { name: "Scenes before and after the fight" });
  await expect(scenes.getByRole("button")).toHaveCount(3);
  const slider = page.getByRole("slider", { name: "Scene" });
  await slider.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(".map-clock")).toHaveText("3:25");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".map-clock")).toHaveText("3:42");
  await page.getByRole("button", { name: "▶ Play" }).click();
  await expect(page.locator(".map-clock")).toHaveText("2:50");
  await page.getByRole("button", { name: "Ⅱ Pause" }).click();
});
