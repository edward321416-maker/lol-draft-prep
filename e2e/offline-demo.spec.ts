import { mkdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test } from "@playwright/test";
import { practiceFirstScreen, prepareBoard, seenProblems, walkDemo } from "./support";

// Opens the offline demo (one HTML file, built by scripts/build-demo.mjs) straight from the disk, with every network
// request blocked and recorded, and walks the coach's main flow in it. Run through `npm run demo:verify`, which sets:
//   DEMO_FILE       the demo to open (required)
//   DEMO_SHOTS_DIR  optional folder for Korean captures of the demo's three screens
const demoFile = process.env.DEMO_FILE;
const shotsDir = process.env.DEMO_SHOTS_DIR;
const ordinaryKey = "cloud9-draft-prep.memos.v1";
const demoKey = "cloud9-draft-prep.demo.memos.v1";
const ordinaryLocaleKey = "cloud9-draft-prep.locale";
const demoLocaleKey = "cloud9-draft-prep.demo.locale";
// A value the app itself could have saved earlier; the demo must neither read, change nor delete it.
const existing = JSON.stringify([{ id: "memo-existing", note: "saved by the app before the demo was opened" }]);
// A memo in the shape an earlier version saved: it has no `window` field (the choice did not exist yet).
const olderMemo = {
  id: "memo-older",
  savedAt: "2026-12-01T09:00:00.000Z",
  sourceKind: "fixture",
  text: "Older memo saved before the window choice existed.",
  opponent: { id: "harbor-hawks", name: "Harbor Hawks", league: "Harbor League" },
  range: { from: "26.18", to: "26.20" },
  lane: "top",
  ours: { top: "Renekton" },
  theirs: { top: "Gnar" },
  fixed: null,
  evidence: null,
};

test("the offline demo runs from file:// with no network, keeps its own storage, and leaves the app's saved memos alone", async ({
  page,
  context,
  browser,
}) => {
  expect(demoFile, "DEMO_FILE names the demo to open").toBeTruthy();
  const url = pathToFileURL(path.resolve(demoFile!)).href;

  // Every request that is not the file itself (or inline data) is refused and counted.
  const blocked: string[] = [];
  const seen: string[] = [];
  await context.route("**/*", (route) => {
    const target = route.request().url();
    if (target.startsWith("file:") || target.startsWith("data:") || target.startsWith("about:")) return route.continue();
    blocked.push(target);
    return route.abort();
  });
  page.on("request", (request) => seen.push(request.url()));
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") problems.push(`${message.type()}: ${message.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  page.on("requestfailed", (request) => problems.push(`requestfailed: ${request.url()}`));

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(url);
  await page.evaluate(
    ([memosKey, memos, localeKey]) => {
      window.localStorage.setItem(memosKey!, memos!);
      window.localStorage.setItem(localeKey!, "en");
    },
    [ordinaryKey, existing, ordinaryLocaleKey],
  );
  await page.reload();

  // 1. It is the app on the virtual games, from a file, with its own notes, and every image is inside the file.
  expect(await page.evaluate(() => window.location.protocol)).toBe("file:");
  await expect(page).toHaveTitle("Cloud9 Draft Prep · Offline demo");
  await expect(page.getByRole("heading", { level: 1, name: "Which lane does their jungler visit most?" })).toBeVisible();
  await expect(page.getByText("Virtual data")).toBeVisible();
  await expect(page.getByTestId("demo-note")).toContainText("Offline demo");
  await expect(page.locator(".lane-column")).toHaveCount(3);
  await expect(page.getByTestId("memory-only-note")).toHaveCount(0); // browser storage works from a file
  expect(await page.locator('script[src], link[href]:not([href^="data:"]), img[src]:not([src^="data:"]), iframe').count()).toBe(0);
  const portraits = page.locator('.face[data-portrait="yes"] img');
  expect(await portraits.count()).toBeGreaterThan(5);
  for (const image of await portraits.all()) {
    expect(await image.getAttribute("src")).toMatch(/^data:image\/png;base64,/);
    expect(await image.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0), "the portrait decoded").toBe(true);
  }

  // 2. The lane compare: 8 or 10 minutes.
  const pressure = page.locator('.lane-column[data-lane="top"]').getByTestId("lane-pressure");
  await expect(pressure).toContainText("Jungler pressure 3 / 6 games");
  await page.locator(".window-field .chip").nth(1).click();
  await expect(pressure).toContainText("Jungler pressure 2 / 7 games");
  await page.locator(".window-field .chip").nth(0).click();
  await expect(pressure).toContainText("Jungler pressure 3 / 6 games");

  // 3. Candidate switch, board, League reference scene at 4:18, memo, window 10 -> 8, reopen, back to the board.
  const memoText = "Offline demo memo: Lulu peels the 3:42 dive.";
  await walkDemo(page, "en", memoText, "Memo saved with the game and time shown above.");
  await expect(page.getByTestId("memory-only-note")).toHaveCount(0);
  const map = page.getByTestId("match-map");
  await expect(map.locator("img.terrain")).toHaveAttribute("src", /^data:image\/png;base64,/);
  await expect(map.locator(".marker").first()).toBeVisible();
  const demoStored = await page.evaluate((key) => window.localStorage.getItem(key), demoKey);
  expect(demoStored).toContain("Offline demo memo");

  // 4. Memos are stored and come back after a reload; picks and bans are the screen's own memory and do not.
  await page.reload();
  await page.locator('.screen-nav .tab[data-screen="scene"]').click();
  await expect(page.locator(".memo-item")).toHaveCount(1);
  await page.locator('.screen-nav .tab[data-screen="board"]').click();
  await expect(page.getByTestId("page-meta")).toContainText("0 of 5 picks confirmed");
  await expect(page.getByTestId("bans-ours")).toContainText("0 / 5 bans");

  // 5. A memo saved by an earlier version (no `window` field) is listed next to the new one; it reopens on the 8-minute
  // window it was made on, in its own lane, and is not rewritten.
  await page.evaluate(
    ([key, older]) => {
      const list = JSON.parse(window.localStorage.getItem(key!)!);
      window.localStorage.setItem(key!, JSON.stringify([...list, JSON.parse(older!)]));
    },
    [demoKey, JSON.stringify(olderMemo)],
  );
  await page.reload();
  await page.locator('.screen-nav .tab[data-screen="scene"]').click();
  await expect(page.locator(".memo-item")).toHaveCount(2);
  await page.locator(".memo-item").filter({ hasText: olderMemo.text }).getByRole("button", { name: "Reopen" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("When the jungler joined the Top lane");
  await expect(page.locator(".window-field .chip").nth(1)).toHaveAttribute("aria-pressed", "true");

  // 6. Korean, and it is remembered under the demo's own key.
  await page.locator(".locale-switch").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("탑에서 정글러가 합류한 순간");
  await expect(page.getByTestId("demo-note")).toContainText("오프라인 데모");
  await expect(page.getByTestId("memory-only-note")).toHaveCount(0);

  // 8. What the demo did and did not touch.
  const storage = await page.evaluate(() => {
    const entries: Record<string, string | null> = {};
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i)!;
      entries[key] = window.localStorage.getItem(key);
    }
    return entries;
  });
  expect(Object.keys(storage).sort()).toEqual([demoKey, demoLocaleKey, ordinaryKey, ordinaryLocaleKey].sort());
  expect(storage[ordinaryKey], "the saved memos of the app are exactly as they were").toBe(existing);
  expect(storage[ordinaryLocaleKey], "the app's language choice is as it was, although the demo was switched to Korean").toBe("en");
  expect(storage[demoLocaleKey]).toBe("ko");
  const kept = JSON.parse(storage[demoKey]!) as { id: string }[];
  expect(kept).toHaveLength(2);
  expect(kept.find((entry) => entry.id === olderMemo.id), "the older memo is stored exactly as it was").toEqual(olderMemo);
  expect(blocked, "no request left the file").toEqual([]);
  expect(
    seen.filter((address) => !address.startsWith("file:") && !address.startsWith("data:")),
    "every request is the file itself or inline data",
  ).toEqual([]);
  expect(problems, "nothing logged as an error or warning").toEqual([]);

  // 9. Korean captures of the demo itself, when a folder is given: the three screens at three widths. Each width is its own
  // browser context, so its storage is empty and the memo typed for the capture is the only one in it (an earlier version
  // took the widths one after another in one storage, and the last capture showed the memos of the first two as well).
  if (shotsDir) {
    mkdirSync(shotsDir, { recursive: true });
    for (const size of [
      { width: 1440, height: 900 },
      { width: 820, height: 1000 },
      { width: 390, height: 844 },
    ]) {
      const shotContext = await browser.newContext({ viewport: size, timezoneId: "UTC" });
      await shotContext.addInitScript(([key]) => window.localStorage.setItem(key!, "ko"), [demoLocaleKey]);
      const shotPage = await shotContext.newPage();
      await shotPage.goto(url);
      await expect(shotPage.getByRole("heading", { level: 1 })).toHaveText("상대 정글러는 어느 라인에 자주 왔나?");
      expect(await shotPage.evaluate((key) => window.localStorage.getItem(key), demoKey), "a clean storage").toBeNull();
      const shot = (name: string) =>
        shotPage.screenshot({ path: path.join(shotsDir, `demo-ko-${name}-${size.width}x${size.height}.png`), fullPage: true });
      await shot("1-lane-compare");
      await prepareBoard(shotPage);
      await shot("2-ban-pick-board");
      await shotPage.getByTestId("open-scene").click();
      await shotPage.getByTestId("scene-screen").waitFor();
      await shotPage.locator('.event[data-time="258"]').click();
      const jungler = (await shotPage.locator(".verdict").innerText()).match(/\(([^)]+)\)/)![1];
      await shotPage.locator("#memo-text").fill(
        `룰루는 상대 자료가 없어요. 참고 경기에서는 ${jungler}가 3:42에 합류하고 4:18에 다시 합류해요. 3:30 전에 강가 와드를 두고, 이것을 상대 팀의 습관으로 읽지는 않아요.`,
      );
      await shotPage.locator(".memo button").click();
      await expect(shotPage.locator(".memo-item"), "exactly the one memo saved for this capture").toHaveCount(1);
      expect(JSON.parse((await shotPage.evaluate((key) => window.localStorage.getItem(key), demoKey))!)).toHaveLength(1);
      await shot("3-match-scene");
      await shotContext.close();
    }
  }
});

// Exercise the file with a real scrollbar gutter, which can make a filter or button wrap on Windows.
test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });

for (const locale of ["ko", "en"] as const) {
  test(`the offline demo shows the scene example and all 20 practice turns whole on a 1280x720 first screen, ${locale}`, async ({ page }) => {
    expect(demoFile, "DEMO_FILE names the demo to open").toBeTruthy();
    const url = pathToFileURL(path.resolve(demoFile!)).href;
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.addInitScript(([key, value]) => window.localStorage.setItem(key!, value!), [demoLocaleKey, locale]);
    await page.goto(url);
    await page.locator(".lane-column").first().waitFor();
    const whole = async (label: string, target: ReturnType<typeof page.locator>) => expect(await seenProblems(target), `${locale}: ${label}`).toEqual([]);

    // The scene: board -> free review -> Lulu -> open the scene -> first involvement -> next observation.
    await page.locator('.screen-nav [data-screen="board"]').click();
    await expect(page.getByTestId("mode-free")).toHaveAttribute("aria-pressed", "true");
    await page.locator('.tile[data-champion="Lulu"]').click();
    await page.getByTestId("open-scene").click();
    await page.getByTestId("moment").waitFor();
    await page.getByTestId("go-first").click();
    await page.getByTestId("next-observation").click();
    await expect(page.locator(".map-clock")).toHaveText("4:18");
    for (const [label, target] of [
      ["the map", page.locator(".map")],
      ["the step buttons", page.locator(".rail-controls")],
      ["the note under the rail", page.getByTestId("rail-note")],
      ["the moment card", page.getByTestId("moment")],
    ] as const) await whole(label, target);
    for (const stop of await page.locator(".rail-stops .stop").all()) await whole("a time under the rail", stop);
    const rows = page.locator(".event");
    await expect(rows).toHaveCount(4);
    for (let index = 0; index < 4; index += 1) await whole(`row ${index + 1} of the list`, rows.nth(index));

    if (process.env.FEARLESS_SHOTS) {
      await page.screenshot({ path: path.join(process.env.FEARLESS_SHOTS, locale + "-map-last-1280.png") });
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
        await page.screenshot({ path: path.join(process.env.FEARLESS_SHOTS, locale + "-map-last-" + width + ".png"), fullPage: width === 390 });
      }
      await page.setViewportSize({ width: 1280, height: 720 });
    }
    // Red, first pick, with no scroll resets between turns.
    await page.locator('.screen-nav .tab[data-screen="board"]').click();
    await page.getByTestId("mode-pro").click();
    await page.getByTestId("pro-board").waitFor();
    await page.getByTestId("side-red").click();
    await page.getByTestId("order-first").click();
    await practiceFirstScreen(page);
  });
}
