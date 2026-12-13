import { expect, test, type Page } from "@playwright/test";
import { MEMO_STORAGE_KEY } from "../src/memo/storage";

// A memo saved once is one memo: by click and by Enter on the Save button, and it stays one while it is reopened, while the
// coach moves between screens, while the window is resized and after a reload. Every test starts in its own browser
// context, so its storage is empty. Saving the same text on purpose several times keeps every one of them: nothing in
// the app removes a memo that merely looks like another.

const stored = (page: Page) =>
  page.evaluate((key) => (JSON.parse(window.localStorage.getItem(key) ?? "[]") as { id: string; text: string }[]), MEMO_STORAGE_KEY);

async function openScene(page: Page, locale: "en" | "ko") {
  await page.goto("/");
  await page.locator(".lane-column").first().waitFor();
  if ((await page.locator("html").getAttribute("lang")) !== locale) await page.locator(".locale-switch").click();
  await expect(page.locator("html")).toHaveAttribute("lang", locale);
  await page.locator('.lane-column[data-lane="bot"] .primary').click();
  await page.locator('.tile[data-champion="Lulu"]').click();
  await page.getByTestId("open-scene").click();
  await page.locator('.event[data-time="258"]').click();
  await expect(page.locator(".map-clock")).toHaveText("4:18");
}

const memos = (page: Page) => page.locator(".memo-item");
const goTo = (page: Page, screen: "lanes" | "board" | "scene") => page.locator(`.screen-nav .tab[data-screen="${screen}"]`).click();

for (const locale of ["en", "ko"] as const) {
  for (const how of ["click", "Enter on the button"] as const) {
    test(`one save by ${how} is one memo, through reopen, screens, resize and reload (${locale})`, async ({ page }) => {
      await openScene(page, locale);
      await expect(memos(page)).toHaveCount(0);
      expect(await stored(page)).toHaveLength(0);

      await page.locator("#memo-text").fill(locale === "ko" ? "한 번만 저장하는 메모" : "A memo saved once");
      if (how === "click") {
        await page.locator(".memo button").click();
      } else {
        await page.locator(".memo button").focus();
        await page.keyboard.press("Enter");
      }
      await expect(memos(page)).toHaveCount(1);
      await expect(page.locator("#memo-text")).toHaveValue("");
      expect(await stored(page)).toHaveLength(1);
      const [saved] = await stored(page);

      // Reopen it.
      await memos(page).first().locator(".memo-actions button:not(.quiet)").click();
      await expect(memos(page)).toHaveCount(1);
      expect(await stored(page)).toHaveLength(1);

      // Move through the screens and back.
      await goTo(page, "lanes");
      await goTo(page, "board");
      await goTo(page, "scene");
      await expect(memos(page)).toHaveCount(1);

      // Resize: narrower, narrowest, wide again.
      for (const width of [820, 390, 1440]) {
        await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
        await expect(memos(page)).toHaveCount(1);
      }
      expect(await stored(page)).toHaveLength(1);

      // Reload: the same single memo, with the same id.
      await page.reload();
      await goTo(page, "scene");
      await expect(memos(page)).toHaveCount(1);
      const after = await stored(page);
      expect(after).toHaveLength(1);
      expect(after[0]!.id).toBe(saved!.id);
    });
  }
}

test("Enter inside the memo text adds a new line and saves nothing; a double click on Save saves one memo", async ({ page }) => {
  await openScene(page, "en");
  await page.locator("#memo-text").fill("first line");
  await page.locator("#memo-text").press("Enter");
  await page.locator("#memo-text").pressSequentially("second line");
  await expect(memos(page)).toHaveCount(0);
  expect(await stored(page)).toHaveLength(0);
  await expect(page.locator("#memo-text")).toHaveValue("first line\nsecond line");

  // The text is emptied by the first click, so a second click of a double click has nothing to save.
  await page.locator(".memo button").dblclick();
  await expect(memos(page)).toHaveCount(1);
  expect(await stored(page)).toHaveLength(1);
  await expect(page.locator(".memo .saved")).toHaveText("Write a note before saving.");
});

test("memos the coach saved on purpose, even identical ones, are all kept and are never merged", async ({ page }) => {
  await openScene(page, "en");
  for (let i = 0; i < 3; i += 1) {
    await page.locator("#memo-text").fill("The same note, saved three times on purpose");
    await page.locator(".memo button").click();
    await expect(memos(page)).toHaveCount(i + 1);
  }
  const list = await stored(page);
  expect(list).toHaveLength(3);
  expect(new Set(list.map((memo) => memo.id)).size).toBe(3);
  await page.reload();
  await goTo(page, "scene");
  await expect(memos(page)).toHaveCount(3);
  // Opening one and deleting one leaves the others.
  await memos(page).first().locator(".memo-actions button.quiet").click();
  await expect(memos(page)).toHaveCount(2);
  expect(await stored(page)).toHaveLength(2);
});

test("each browser context has its own memos, so one capture or user never adds to another's", async ({ browser }) => {
  const options = { baseURL: test.info().project.use.baseURL, viewport: { width: 1440, height: 900 } };
  const first = await (await browser.newContext(options)).newPage();
  const second = await (await browser.newContext(options)).newPage();
  await openScene(first, "en");
  await first.locator("#memo-text").fill("only in the first context");
  await first.locator(".memo button").click();
  await expect(memos(first)).toHaveCount(1);
  await openScene(second, "en");
  await expect(memos(second)).toHaveCount(0);
  expect(await stored(second)).toHaveLength(0);
  await first.context().close();
  await second.context().close();
});
