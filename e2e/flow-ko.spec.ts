import { expect, test, type Page } from "@playwright/test";
import { MEMO_STORAGE_KEY } from "../src/memo/storage";

// The same path in Korean: the lane comparison, the board, the match scene and the memo, with Korean champion names,
// Korean search and Korean reasons for every refusal.

async function korean(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /Language/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("상대 정글러는 어느 라인에 자주 왔나?");
}
const tile = (page: Page, champion: string) => page.locator(`.tile[data-champion="${champion}"]`);
const ours = (page: Page, position: string) => page.locator(`.pick-row[data-side="ours"][data-position="${position}"]`);

test("한국어: 라인 비교에서 밴픽 보드, 리그 참고 장면, 메모까지", async ({ page }) => {
  // Every champion has a portrait; refuse Pyke's file the way a broken link would, to see the Korean text fallback.
  await page.route("**/assets/Pyke-*.png", (route) => route.abort());
  await korean(page);
  await expect(page.getByRole("button", { name: "라인 비교" })).toHaveAttribute("aria-current", "page");
  // Champion names are the Korean ones, with a portrait next to them.
  const bot = page.locator('.lane-column[data-lane="bot"]');
  await expect(bot).toContainText("루시안 · 나미");
  await expect(bot.locator(".candidate").first().locator("select")).toContainText("브라움");
  await expect(bot.locator(".face[data-portrait=\"yes\"]").first()).toBeVisible();
  await expect(bot).toContainText("정글 압박 4 / 7세트");
  await expect(bot.locator(".candidate").first()).toContainText("상대 정글러 개입");

  await bot.locator(".primary").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("서포터 자리는 누가 맡을까?");
  await expect(page.getByTestId("page-meta")).toContainText("5픽 중 0픽 확정");
  await expect(ours(page, "support")).toContainText("브라움");
  await expect(page.locator('.pick-row[data-side="theirs"][data-position="jungle"]')).toContainText("바이");

  // A search by Korean name; a champion without a portrait keeps its Korean name and role.
  await page.locator("#chooser-search").fill("룰");
  await expect(page.locator(".tile")).toHaveCount(1);
  await tile(page, "Lulu").click();
  await expect(page.locator('.cand-card[data-slot="0"]')).toContainText("룰루");
  await expect(page.locator('.cand-card[data-slot="0"]')).toContainText("상대 0세트");
  await expect(page.locator('.cand-card[data-slot="0"]')).toContainText("리그 참고 2세트");
  await expect(page.getByTestId("board-summary")).toContainText("리그 참고");
  await expect(page.getByTestId("first-involvement")).toHaveText("니달리 첫 개입 3:42");
  await page.locator("#chooser-search").fill("파이");
  await expect(tile(page, "Pyke")).toContainText("파이크");
  await expect(tile(page, "Pyke").locator(".face")).toHaveAttribute("data-portrait", "no");
  await page.locator("#chooser-search").fill("");

  // Refusals in Korean.
  await page.getByLabel("고를 수 없는 챔피언도 보기").check();
  await expect(tile(page, "Nami")).toContainText("상대 픽");
  await expect(tile(page, "Nami")).toContainText("상대가 쓰는 챔피언이에요 (서포터)");
  await page.getByRole("button", { name: "우리 밴", exact: true }).click();
  await tile(page, "Rell").click();
  await page.getByRole("button", { name: "후보", exact: true }).click();
  await expect(tile(page, "Rell")).toContainText("우리 밴");
  await expect(tile(page, "Rell")).toContainText("우리 팀이 밴했어요");
  await expect(page.getByTestId("bans-ours")).toContainText("1 / 5 밴");
  await page.getByTestId("undo-draft").click();
  await expect(page.getByTestId("bans-ours")).toContainText("0 / 5 밴");

  // Confirm, then the scene.
  await expect(page.getByTestId("confirm-pick")).toHaveText("룰루 서포터 확정");
  await page.getByTestId("confirm-pick").click();
  await expect(ours(page, "support")).toContainText("확정 · 1번째");
  await page.getByTestId("open-scene").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("바텀에서 정글러가 합류한 순간");
  await expect(page.getByTestId("source-tag")).toHaveText("리그 참고");
  await expect(page.locator(".source-count")).toHaveText("Harbor Hawks 0세트 · 참고 2세트");
  await expect(page.locator(".case-select option:checked")).toContainText("정글러 첫 개입 3:42");
  await page.locator('.event[data-time="258"]').click();
  await expect(page.locator(".map-badge")).toContainText("현재 장면");
  await expect(page.locator(".map-clock")).toHaveText("4:18");
  await expect(page.getByTestId("first-involvement-time")).toContainText("첫 개입");
  await expect(page.getByTestId("first-involvement-time")).toContainText("3:42");
  await expect(page.locator('[data-testid="match-map"] [data-position="jungle"]')).toContainText("니달리");

  // The memo, then back with the pick kept.
  await page.getByLabel("바텀 밴픽 메모").fill("룰루는 상대 자료가 없어 판단 보류, 4:18 강가 합류를 확인.");
  await expect(page.getByTestId("memo-attached")).toContainText("리그 참고");
  await expect(page.getByTestId("memo-attached")).toContainText("1세트 · 장면 4:18");
  await page.getByRole("button", { name: "메모 저장" }).click();
  await expect(page.getByRole("listitem", { name: "메모: Harbor Hawks, 바텀" })).toContainText("이즈리얼 · 룰루 vs 루시안 · 나미");
  const stored = await page.evaluate((key) => window.localStorage.getItem(key), MEMO_STORAGE_KEY);
  expect(stored).toContain("룰루는 상대 자료가 없어");
  await page.getByTestId("scene-back").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("서포터 자리는 누가 맡을까?");
  await expect(ours(page, "support")).toHaveAttribute("data-status", "confirmed");
  await expect(page.getByTestId("page-meta")).toContainText("5픽 중 1픽 확정");
});
