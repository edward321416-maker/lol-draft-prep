import { mkdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test } from "@playwright/test";

// Opens the offline demo (one HTML file, built by scripts/build-demo.mjs) straight from the disk, with every network
// request blocked and recorded, and walks the coach's main flow in it. Run through `npm run demo:verify`, which sets:
//   DEMO_FILE       the demo to open (required)
//   DEMO_SHOTS_DIR  optional folder for Korean captures of the demo at the three screen sizes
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

test("the offline demo runs from file:// with no network and leaves the app's saved memos alone", async ({ page, context }) => {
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

  // 1. It is the app on the virtual games, from a file, with its own notes.
  expect(await page.evaluate(() => window.location.protocol)).toBe("file:");
  await expect(page).toHaveTitle("Cloud9 Draft Prep · Offline demo");
  await expect(page.getByRole("heading", { level: 1, name: "Lane scouting" })).toBeVisible();
  await expect(page.getByText("Virtual data")).toBeVisible();
  await expect(page.getByTestId("demo-note")).toContainText("Offline demo");
  await expect(page.locator(".lane-column")).toHaveCount(3);
  // Browser storage works from a file, so there is nothing to warn about.
  await expect(page.getByTestId("memory-only-note")).toHaveCount(0);
  expect(await page.locator('script[src], link[href]:not([href^="data:"]), img[src]:not([src^="data:"]), iframe').count()).toBe(0);

  const columns = page.locator(".lane-column");
  const card = (lane: number, slot: number) => columns.nth(lane).locator(".candidate").nth(slot);
  const pressure = (lane: number) => columns.nth(lane).getByTestId("lane-pressure");
  await expect(card(0, 0)).toContainText("Renekton");
  await expect(card(0, 0)).toContainText("1 / 3");
  await expect(pressure(0)).toContainText("Jungler pressure 3 / 6 games");

  // 2. Switching a candidate.
  const topB = page.locator('.candidate[data-lane="top"][data-slot="1"] select');
  await topB.selectOption("Jax");
  await expect(topB).toHaveValue("Jax");
  await expect(card(0, 1)).toContainText("Jax");
  await topB.selectOption("Rumble");

  // 3. 8 or 10 minutes.
  const tenMinutes = page.getByRole("button", { name: "First 10 min", exact: true });
  const eightMinutes = page.getByRole("button", { name: "First 8 min", exact: true });
  await expect(tenMinutes).toHaveAttribute("aria-pressed", "true");
  await eightMinutes.click();
  await expect(pressure(0)).toContainText("Jungler pressure 2 / 7 games");
  await expect(page.locator(".candidate-notes")).toContainText("in the first 8 min");
  await tenMinutes.click();
  await expect(pressure(0)).toContainText("Jungler pressure 3 / 6 games");

  // The shared ADC lead is one row; the folded details open and close.
  await expect(page.getByTestId("lead-bot-shared")).toContainText("Ezreal vs Lucian");
  await expect(page.locator(".lead-row-detail")).toHaveCount(0);
  await page.getByRole("button", { name: "Show intervals and 15:00", exact: true }).click();
  await expect(page.getByTestId("lead-bot-shared").locator(".lead-row-detail")).toContainText("At 15:00");
  await page.getByRole("button", { name: "Hide intervals and 15:00", exact: true }).click();

  // 4. A League reference when the opponent never faced the matchup.
  const botB = page.locator('.candidate[data-lane="bot"][data-slot="1"] select');
  await botB.selectOption("Lulu");
  const reference = page.getByTestId("league-reference");
  await expect(reference).toHaveText("League reference · Delta Drift vs Lantern Club · Patch 26.19");
  await expect(card(2, 1)).toContainText("0 own games with this matchup");
  await expect(page.locator(".case-select option:checked")).toContainText("Jungler first involved 3:42");

  // 5. The timeline.
  await page.locator('.event[data-time="258"]').click();
  await expect(page.locator(".map-clock")).toHaveText("4:18");
  await expect(page.locator(".map-badge")).toContainText("Scene");
  await page.getByRole("slider", { name: "Scene" }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(".map-clock")).toHaveText("3:42");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".map-clock")).toHaveText("4:18");
  await page.getByRole("button", { name: "▶ Play" }).click();
  await expect(page.locator(".map-clock")).toHaveText("3:05");
  await page.getByRole("button", { name: "Ⅱ Pause" }).click();

  // 6. A memo is saved under the demo's own key, and reopened after everything else changed.
  await page.locator('.event[data-time="258"]').click();
  await page.locator("#memo-text").fill("Offline demo memo: Lulu peels the 3:42 dive.");
  await page.locator(".memo button").click();
  const memo = page.locator(".memo-item").first();
  await expect(memo).toContainText("League reference");
  await expect(memo).toContainText("Delta Drift vs Lantern Club · Patch 26.19 · Game 1 · scene 4:18");
  await expect(page.locator(".memo .saved")).toHaveText("Memo saved with the game and time shown above.");
  await expect(page.getByTestId("memory-only-note")).toHaveCount(0);
  const demoStored = await page.evaluate((key) => window.localStorage.getItem(key), demoKey);
  expect(demoStored).toContain("Offline demo memo");

  await botB.selectOption("Karma");
  await eightMinutes.click();
  await page.getByLabel("Patches from").selectOption("26.19");
  await memo.getByRole("button", { name: "Reopen" }).click();
  await expect(botB).toHaveValue("Lulu");
  await expect(page.getByLabel("Patches from")).toHaveValue("26.18");
  await expect(tenMinutes).toHaveAttribute("aria-pressed", "true"); // the memo was saved on the 10-minute window
  await expect(page.locator(".map-clock")).toHaveText("4:18");
  await expect(reference).toHaveText("League reference · Delta Drift vs Lantern Club · Patch 26.19");

  // 7. It survives a reload (the demo's own key) and speaks Korean.
  await page.reload();
  await expect(page.locator(".memo-item")).toHaveCount(1);
  await page.getByRole("button", { name: /Language/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("라인 스카우팅");
  await expect(page.getByTestId("demo-note")).toContainText("오프라인 데모");
  await expect(page.locator(".memo-item").first()).toContainText("장면 4:18");
  await expect(page.getByTestId("memory-only-note")).toHaveCount(0);

  // 7b. A memo saved by an earlier version (no `window` field) sits in storage next to the new one: both are listed,
  // and the old one reopens on the 8-minute window it was made on, in its own lane, without being rewritten.
  await page.evaluate(
    ([key, older]) => {
      const list = JSON.parse(window.localStorage.getItem(key!)!);
      window.localStorage.setItem(key!, JSON.stringify([...list, JSON.parse(older!)]));
    },
    [demoKey, JSON.stringify(olderMemo)],
  );
  await page.reload();
  await expect(page.locator(".memo-item")).toHaveCount(2);
  await page.locator(".memo-item").filter({ hasText: olderMemo.text }).getByRole("button", { name: "다시 열기" }).click();
  await expect(page.getByRole("button", { name: "초반 8분", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".lane-column.selected")).toHaveAttribute("data-lane", "top");

  // 8. Korean captures of the demo itself, when a folder is given.
  if (shotsDir) {
    mkdirSync(shotsDir, { recursive: true });
    for (const size of [
      { width: 1440, height: 900 },
      { width: 1280, height: 720 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(size);
      await page.reload();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("라인 스카우팅");
      await page.screenshot({ path: path.join(shotsDir, `offline-demo-ko-first-${size.width}x${size.height}.png`) });
      await page.screenshot({ path: path.join(shotsDir, `offline-demo-ko-full-${size.width}x${size.height}.png`), fullPage: true });
    }
  }

  // 9. What the demo did and did not touch.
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
  expect(kept.map((entry) => entry.id)).toHaveLength(2);
  expect(kept.find((entry) => entry.id === olderMemo.id), "the older memo is stored exactly as it was").toEqual(olderMemo);
  expect(blocked, "no request left the file").toEqual([]);
  expect(
    seen.filter((address) => !address.startsWith("file:") && !address.startsWith("data:")),
    "every request is the file itself or inline data",
  ).toEqual([]);
  expect(problems, "nothing logged as an error or warning").toEqual([]);
});
