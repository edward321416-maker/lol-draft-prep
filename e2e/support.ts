import { expect, type FrameLocator, type Page } from "@playwright/test";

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
  await tab("scene").click();
}
