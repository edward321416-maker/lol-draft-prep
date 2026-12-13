import { expect, test } from "@playwright/test";
import { RIOT_NOTICE } from "../src/legal";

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

  // 2. Three lanes side by side: fixed order, equal height, one summary each.
  const lanes = page.locator(".lane-board .lane");
  await expect(lanes).toHaveCount(3);
  await expect(lanes.nth(0)).toContainText("Top");
  await expect(lanes.nth(1)).toContainText("Mid");
  await expect(lanes.nth(2)).toContainText("Bot");
  await expect(lanes.nth(0)).toContainText("Renekton");
  await expect(lanes.nth(0)).toContainText("1 / 3");
  await expect(lanes.nth(1)).toContainText("2 / 2");
  await expect(lanes.nth(2)).toContainText("Ezreal · Braum");
  await expect(lanes.nth(2)).toContainText("2 / 3");
  const heights = await lanes.evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().height)));
  expect(new Set(heights).size).toBe(1);

  // Keyboard: Tab-able buttons; Enter on the Top card selects it and keeps the other two summaries.
  await lanes.nth(0).focus();
  await page.keyboard.press("Enter");
  await expect(lanes.nth(0)).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "Top candidates" })).toBeVisible();
  await expect(lanes.nth(1)).toContainText("2 / 2");
  await expect(lanes.nth(2)).toContainText("2 / 3");
  await lanes.nth(2).click();
  await expect(page.getByRole("heading", { name: "Bot candidates" })).toBeVisible();

  // The first game opens on the 3:42 dive.
  await expect(page.locator(".map-clock")).toHaveText("3:42");
  await expect(page.getByTestId("league-reference")).toHaveCount(0);

  // 3. Change the bot candidate to one the Hawks never faced: a League reference game opens.
  const candidateB = page.getByLabel("Candidate B Support");
  await candidateB.selectOption("Lulu");
  const reference = page.getByTestId("league-reference");
  await expect(reference).toHaveText("League reference · Delta Drift vs Lantern Club · Patch 26.19");
  await expect(page.locator(".candidate").nth(1)).toContainText("0 games with this matchup");
  await expect(page.locator(".candidate").nth(1)).toContainText("League reference: 2 games");
  await expect(lanes.nth(2)).toContainText("No games");
  await expect(page.locator(".case-select option:checked")).toContainText("League reference · Delta Drift vs Lantern Club");
  await expect(page.locator(".verdict")).toContainText("joins 2 fights: 3:42, 4:18");

  // 4. Open the 3:42 and the 4:18 scene.
  const scenes = page.getByRole("group", { name: "Scenes before and after the fight" });
  await scenes.getByRole("button", { name: /3:42/ }).click();
  await expect(page.locator(".map-clock")).toHaveText("3:42");
  await expect(scenes.getByRole("button", { name: /3:42/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[data-testid="match-map"] [data-position="jungle"][data-side="opponent"]')).toHaveCount(1);
  await scenes.getByRole("button", { name: /4:18/ }).click();
  await expect(page.locator(".map-clock")).toHaveText("4:18");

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

  // 5. Save a memo tied to this game and time.
  await expect(page.getByTestId("memo-attached")).toContainText("Delta Drift vs Lantern Club · Patch 26.19 · Game 1 · 4:18");
  await page.getByLabel("Bot draft memo").fill("Lulu answers the river fight: keep the jungler off the first back.");
  await page.getByRole("button", { name: "Save memo" }).click();
  const memo = page.getByRole("listitem", { name: "Memo: Harbor Hawks, Bot" });
  await expect(memo).toContainText("Ezreal · Lulu vs Lucian · Nami");
  await expect(memo).toContainText("League reference");
  await expect(memo).toContainText("Delta Drift vs Lantern Club · Patch 26.19 · Game 1 · 4:18");

  // 6. Change the candidate: the evidence is now another game.
  await candidateB.selectOption("Karma");
  await expect(page.getByTestId("league-reference")).toHaveCount(0);
  await expect(lanes.nth(2)).toContainText("1 / 2");
  await expect(page.locator(".case-select option:checked")).not.toContainText("Delta Drift vs Lantern Club");

  // 7. Reopen the memo: the original game, time and champion sets come back.
  await memo.getByRole("button", { name: "Reopen" }).click();
  await expect(candidateB).toHaveValue("Lulu");
  await expect(page.getByTestId("league-reference")).toHaveText("League reference · Delta Drift vs Lantern Club · Patch 26.19");
  await expect(page.locator(".map-clock")).toHaveText("4:18");
  await expect(scenes.getByRole("button", { name: /4:18/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "Match scene" })).toBeFocused();

  // The memo survives a reload and still reopens.
  await page.reload();
  await expect(page.getByRole("listitem", { name: "Memo: Harbor Hawks, Bot" })).toBeVisible();
  await page.getByRole("listitem", { name: "Memo: Harbor Hawks, Bot" }).getByRole("button", { name: "Reopen" }).click();
  await expect(page.locator(".map-clock")).toHaveText("4:18");
  await expect(page.getByTestId("league-reference")).toContainText("Lantern Club");
});
