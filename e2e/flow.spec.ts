import { expect, test } from "@playwright/test";
import { RIOT_NOTICE } from "../src/legal";
import { MEMO_STORAGE_KEY } from "../src/memo/storage";

test("scout a lane, open a League reference, save a memo and reopen it after the candidates changed", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Lane scouting" })).toBeVisible();
  await expect(page.getByText("Virtual data")).toBeVisible();
  await expect(page.getByRole("contentinfo")).toContainText(RIOT_NOTICE);

  // 1. Pick an opponent (another one first, then the Hawks).
  const opponent = page.getByLabel("Opponent", { exact: true });
  await opponent.selectOption({ label: "Delta Drift · Harbor League" });
  await expect(opponent).toHaveValue("delta-drift");
  await opponent.selectOption({ label: "Harbor Hawks · Harbor League" });
  await expect(opponent).toHaveValue("harbor-hawks");

  // 2. Three lanes side by side: fixed order, equal height, both candidates of each lane in view.
  const columns = page.locator(".lane-column");
  await expect(columns).toHaveCount(3);
  await expect(columns.nth(0)).toContainText("Top");
  await expect(columns.nth(1)).toContainText("Mid");
  await expect(columns.nth(2)).toContainText("Bot");
  const heights = await columns.evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().height)));
  expect(new Set(heights).size).toBe(1);
  const card = (lane: number, slot: number) => columns.nth(lane).locator(".candidate").nth(slot);
  await expect(card(0, 0)).toContainText("Renekton");
  await expect(card(0, 0)).toContainText("1 / 3");
  await expect(card(0, 0)).toContainText("their jungler came");
  await expect(card(0, 0)).toContainText("Harbor Hawks games with this exact matchup");
  await expect(card(1, 0)).toContainText("Ahri");
  await expect(card(1, 0)).toContainText("2 / 2");
  await expect(card(2, 0)).toContainText("Braum");
  await expect(card(2, 0)).toContainText("2 / 3");
  await expect(card(2, 1)).toContainText("Karma");

  // The jungler window starts on the first 10 minutes; the opponent's pressure over all its games sits next to the league's.
  const tenMinutes = page.getByRole("button", { name: "First 10 min", exact: true });
  const eightMinutes = page.getByRole("button", { name: "First 8 min", exact: true });
  await expect(tenMinutes).toHaveAttribute("aria-pressed", "true");
  await expect(eightMinutes).toHaveAttribute("aria-pressed", "false");
  const pressure = (lane: number) => columns.nth(lane).getByTestId("lane-pressure");
  await expect(pressure(0)).toContainText("Jungler pressure 3 / 6 games");
  await expect(pressure(1)).toContainText("Jungler pressure 2 / 6 games");
  await expect(pressure(2)).toContainText("Jungler pressure 4 / 7 games");
  await expect(pressure(2)).toContainText("league");
  await expect(page.locator(".candidate-notes")).toContainText("came to the lane or fought in the first 10 min");
  // The usual pick says how many of the opponent's games it covers.
  await expect(page.getByTestId("usual-pick-bot")).toContainText("Usual pick Lucian · Nami · 7 of 9 games");
  await expect(page.getByTestId("usual-pick-top")).toContainText("Usual pick Gnar · 8 of 9 games · next: Jax 1");

  // Switching to 8 minutes refreshes every number that depends on the window, and not the gold lead.
  const sharedLead = page.getByTestId("lead-bot-shared");
  const leadBefore = await sharedLead.innerText();
  await eightMinutes.click();
  await expect(eightMinutes).toHaveAttribute("aria-pressed", "true");
  await expect(pressure(0)).toContainText("Jungler pressure 2 / 7 games");
  await expect(pressure(2)).toContainText("Jungler pressure 3 / 8 games");
  await expect(page.locator(".candidate-notes")).toContainText("in the first 8 min");
  expect(await sharedLead.innerText()).toBe(leadBefore);
  await tenMinutes.click();
  await expect(pressure(2)).toContainText("Jungler pressure 4 / 7 games");

  // The gold lead is a control group of games by any team, kept apart from the opponent's own games on the cards.
  // Few games behind the top-lane lead: the value is muted, labelled, the pool says "all leagues", and no edge is claimed.
  const topLead = page.getByTestId("lead-top-0");
  await expect(columns.nth(0).locator(".leads-title")).toHaveText("Gold lead at 10:00 · control group");
  await expect(topLead).toContainText("Renekton vs Gnar");
  await expect(topLead).toContainText("3 games by any team · all leagues");
  await expect(topLead).toContainText("few games");
  await expect(topLead).toHaveClass(/muted/);
  await expect(columns.nth(0).getByTestId("edge-line")).toContainText("Fewer than five games");

  // The intervals and the 15:00 values stay folded until they are asked for, in every lane at once.
  const detailsToggle = page.getByRole("button", { name: "Show intervals and 15:00", exact: true });
  await expect(detailsToggle).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".lead-row-detail")).toHaveCount(0);
  await expect(columns.nth(0).locator(".pressure-interval")).toHaveCount(0);

  // Both bot candidates share the ADC, so the lead (ADC against ADC) is ONE shared row from the league's games and
  // cannot be read as a number per support.
  await expect(columns.nth(2).locator(".leads-title")).toHaveText("ADC gold lead at 10:00 · control group");
  await expect(sharedLead).toContainText("Ezreal vs Lucian");
  await expect(sharedLead).toContainText("+17");
  await expect(sharedLead).toContainText("10 games by any team · Harbor League");
  await expect(sharedLead).toContainText("One number for both candidates: they have the same ADC");
  await expect(sharedLead).not.toHaveClass(/muted/);
  await expect(columns.nth(2).locator(".lead-row")).toHaveCount(1);
  await expect(page.getByTestId("lead-bot-0")).toHaveCount(0);
  await expect(columns.nth(2).getByTestId("edge-line")).toContainText("same ADC");

  await detailsToggle.click();
  await expect(page.getByRole("button", { name: "Hide intervals and 15:00", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(sharedLead.locator(".lead-row-detail")).toContainText("95% [");
  await expect(sharedLead.locator(".lead-row-detail")).toContainText("At 15:00");
  await expect(topLead.locator(".lead-row-detail")).toContainText("At 15:00");
  await expect(columns.nth(0).locator(".pressure-interval")).toContainText("95%");
  await page.getByRole("button", { name: "Hide intervals and 15:00", exact: true }).click();
  await expect(page.locator(".lead-row-detail")).toHaveCount(0);

  // The bot lane is selected first and opens on the 3:42 dive.
  await expect(columns.nth(2)).toHaveClass(/selected/);
  await expect(page.locator(".map-clock")).toHaveText("3:42");
  await expect(page.getByTestId("league-reference")).toHaveCount(0);

  // Keyboard: the lane heads are buttons; Enter on the Top head opens the top lane's scenes and keeps the other lanes in view.
  await columns.nth(0).locator(".lane-column-head").focus();
  await page.keyboard.press("Enter");
  await expect(columns.nth(0).locator(".lane-column-head")).toHaveAttribute("aria-pressed", "true");
  // The top lane opens on a visit by the jungler (a gank), shown as "Opponent jungler arrives".
  await expect(page.locator(".map-clock")).toHaveText("3:08");
  await expect(page.getByRole("button", { name: /Opponent jungler arrives/ })).toHaveAttribute("aria-pressed", "true");
  await expect(card(1, 0)).toContainText("2 / 2");
  await expect(card(2, 0)).toContainText("2 / 3");
  await columns.nth(2).locator(".lane-column-head").click();
  await expect(page.locator(".map-clock")).toHaveText("3:42");

  // 3. Change the bot candidate to one the Hawks never faced: a League reference game opens.
  const candidateB = page.getByLabel("Candidate B Support");
  await candidateB.selectOption("Lulu");
  const reference = page.getByTestId("league-reference");
  await expect(reference).toHaveText("League reference · Delta Drift vs Lantern Club · Patch 26.19");
  await expect(card(2, 1)).toContainText("0 own games with this matchup");
  await expect(card(2, 1)).toContainText("League reference: 2 games by other teams, not counted above");
  await expect(page.locator(".case-select option:checked")).toContainText("League reference · Delta Drift vs Lantern Club");
  // The game list shows when the jungler FIRST got involved (3:42); the badge on the map shows the scene that is open.
  await expect(page.locator(".case-select option:checked")).toContainText("Jungler first involved 3:42");
  await expect(page.locator(".map-badge")).toContainText("Scene");
  await expect(page.locator(".verdict")).toContainText("came to the lane or fought there 2 times: 3:42, 4:18");
  // The 4:18 fight has a kill row at the same second; the timeline shows the fight once.
  const scenes = page.getByRole("group", { name: "Scenes before and after the fight" });
  await expect(scenes.getByRole("button")).toHaveCount(4);

  // 4. Open the 3:42 and the 4:18 scene.
  await scenes.getByRole("button", { name: /3:42/ }).click();
  await expect(page.locator(".map-clock")).toHaveText("3:42");
  await expect(scenes.getByRole("button", { name: /3:42/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[data-testid="match-map"] [data-position="jungle"][data-side="opponent"]')).toHaveCount(1);
  await scenes.getByRole("button", { name: /4:18/ }).click();
  await expect(page.locator(".map-clock")).toHaveText("4:18");
  await expect(page.locator(".map-badge")).toHaveText("Scene4:18");
  await expect(page.locator(".case-select option:checked")).toContainText("Jungler first involved 3:42");

  // Keyboard on the scene slider steps through the scenes.
  const slider = page.getByRole("slider", { name: "Scene" });
  await slider.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(".map-clock")).toHaveText("3:42");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".map-clock")).toHaveText("4:18");

  // Play starts from the first scene; a second press pauses.
  await page.getByRole("button", { name: "▶ Play" }).click();
  await expect(page.locator(".map-clock")).toHaveText("3:05");
  await page.getByRole("button", { name: "Ⅱ Pause" }).click();
  await scenes.getByRole("button", { name: /4:18/ }).click();

  // 5. Save a memo tied to this game and time, on the 8-minute window (a window change closes the scene, so reopen it).
  await eightMinutes.click();
  await expect(reference).toHaveText("League reference · Delta Drift vs Lantern Club · Patch 26.19");
  await scenes.getByRole("button", { name: /4:18/ }).click();
  await expect(page.getByTestId("memo-attached")).toContainText("Delta Drift vs Lantern Club · Patch 26.19 · Game 1 · scene 4:18");
  await page.getByLabel("Bot draft memo").fill("Lulu answers the river fight: keep the jungler off the first back.");
  await page.getByRole("button", { name: "Save memo" }).click();
  const memo = page.getByRole("listitem", { name: "Memo: Harbor Hawks, Bot" });
  await expect(memo).toContainText("Ezreal · Lulu vs Lucian · Nami");
  await expect(memo).toContainText("League reference");
  await expect(memo).toContainText("Delta Drift vs Lantern Club · Patch 26.19 · Game 1 · scene 4:18");
  const storedAtSave = await page.evaluate((key) => window.localStorage.getItem(key), MEMO_STORAGE_KEY);
  expect(storedAtSave).toContain("Lulu answers the river fight");

  // 6. Change the candidate: the evidence is now another game.
  await candidateB.selectOption("Karma");
  await expect(page.getByTestId("league-reference")).toHaveCount(0);
  await expect(card(2, 1)).toContainText("1 / 2"); // still on the 8-minute window: the visit at 9:20 is outside it
  await tenMinutes.click();
  await expect(card(2, 1)).toContainText("2 / 2"); // the visit at 9:20 counts in the 10-minute window
  await expect(page.locator(".case-select option:checked")).not.toContainText("Delta Drift vs Lantern Club");
  // Also move the patch range, so the reopened memo has more than the candidates to restore.
  const patchFrom = page.getByLabel("Patches from");
  await patchFrom.selectOption("26.19");
  await expect(patchFrom).toHaveValue("26.19");

  // 7. Reopen the memo: the original game, time and champion sets come back.
  await memo.getByRole("button", { name: "Reopen" }).click();
  await expect(candidateB).toHaveValue("Lulu");
  await expect(page.getByLabel("Candidate A Support")).toHaveValue("Braum");
  await expect(page.getByLabel("Held ADC")).toHaveValue("Ezreal");
  await expect(page.getByTestId("league-reference")).toHaveText("League reference · Delta Drift vs Lantern Club · Patch 26.19");
  await expect(page.locator(".case-select option:checked")).toContainText("League reference · Delta Drift vs Lantern Club · Game 1 · 26.19");
  await expect(patchFrom).toHaveValue("26.18"); // the patch range of the memo, not the one set afterwards
  await expect(page.getByLabel("Patches up to")).toHaveValue("26.20");
  await expect(eightMinutes).toHaveAttribute("aria-pressed", "true"); // the window of the memo
  await expect(tenMinutes).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByTestId("memo-attached")).toContainText("Game 1 · scene 4:18");
  await expect(page.locator(".map-clock")).toHaveText("4:18");
  await expect(scenes.getByRole("button", { name: /4:18/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "Match scene" })).toBeFocused();
  // Reopening only reads the memo: what is stored is byte for byte what was saved, and the text is the coach's own.
  expect(await page.evaluate((key) => window.localStorage.getItem(key), MEMO_STORAGE_KEY)).toBe(storedAtSave);

  // The memo survives a reload and still reopens.
  await page.reload();
  await expect(page.getByRole("listitem", { name: "Memo: Harbor Hawks, Bot" })).toBeVisible();
  await page.getByRole("listitem", { name: "Memo: Harbor Hawks, Bot" }).getByRole("button", { name: "Reopen" }).click();
  await expect(page.locator(".map-clock")).toHaveText("4:18");
  await expect(page.getByTestId("league-reference")).toContainText("Lantern Club");
  expect(await page.evaluate((key) => window.localStorage.getItem(key), MEMO_STORAGE_KEY)).toBe(storedAtSave);
});
