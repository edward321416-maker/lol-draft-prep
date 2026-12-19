import { expect, test } from "@playwright/test";
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";
import { CHAMPIONS } from "../src/champions/catalog";
import { newCursor, PRO_PLAN, seenProblems } from "./support";

const defaultClock = fileURLToPath(new URL("./fixtures/synthetic-clock.webm", import.meta.url));
const clock = process.env.VIDEO_TEST_FILE || defaultClock;

test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });

for (const [locale, length] of [["ko", 5], ["en", 3]] as const) {
  test("offline hard Fearless BO" + length + " · " + locale, async ({ page, context }) => {
    test.setTimeout(240_000);
    const requests: string[] = [];
    const errors: string[] = [];
    context.on("request", req => { if (!/^(file|data|blob):/.test(req.url())) requests.push(req.url()); });
    page.on("pageerror", error => errors.push(error.message));
    await context.setOffline(true);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.addInitScript(value => localStorage.setItem("cloud9-draft-prep.demo.locale", value), locale);
    await page.goto(pathToFileURL(process.env.DEMO_FILE!).href);
    const id = (key: string) => page.getByTestId(key);
    const shot = async (key: string, fullPage = false) => {
      if (process.env.FEARLESS_SHOTS) await page.screenshot({ path: join(process.env.FEARLESS_SHOTS, locale + "-" + key + ".png"), fullPage });
    };
    const fit = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await page.locator(".lane-column").first().waitFor();
    await page.locator('.screen-nav [data-screen="board"]').click();
    await id("mode-pro").click();
    await id("format-" + length).click();
    const board = id("pro-board");
    const tile = (name: string) => page.locator('.pro-chooser .tile[data-champion="' + name + '"]');
    const search = board.getByRole("searchbox");
    const plan = PRO_PLAN;
    const first = [...plan.ours, ...plan.theirs].map(([name]) => name);
    const others = CHAMPIONS.map(c => c.en).filter(name => !first.includes(name) && !plan.bans.includes(name));
    const played: string[] = [];
    const opponent = page.locator("#opponent-select");
    for (let game = 1; game <= length; game++) {
      const side = game % 2 === 1 ? "red" : "blue";
      const order = game === 2 || game === 3 ? "second" : "first";
      await id("side-" + side).click();
      await id("order-" + order).click();
      await expect(id("series")).toHaveAttribute("data-game", String(game));
      await expect(id("locks")).toContainText(String(played.length));
      await expect(id("remaining")).toHaveText(String(173 - played.length));
      await expect(id("ban-count")).toHaveText("0");
      await expect(id("pick-count")).toHaveText("0");
      await expect(id("next-game")).toHaveCount(0);
      await expect(board.locator(".tile")).toHaveCount(173 - played.length);
      await expect(tile("Aatrox")).toHaveAttribute("data-selectable", "true");
      await fit();
      await shot("g" + game + "-start");
      if (game === 2 || game === 5) {
        await id("locks").click();
        await expect(page.locator("dialog[open] .face")).toHaveCount(played.length);
        await shot("g" + game + "-locks");
        await id("close-locks").click();
        for (const name of ["Lulu", "Pyke"]) {
          await search.fill(name);
          await expect(tile(name)).toHaveAttribute("data-status", "locked");
          await expect(tile(name)).toHaveAttribute("aria-disabled", "true");
          await expect(tile(name)).toContainText(name === "Lulu" ? "Cloud9" : "Harbor Hawks");
          await tile(name).click({ force: true });
          await expect(id("pro-preview")).toHaveAttribute("data-empty", "true");
          if (name === "Lulu") await shot("g" + game + "-lock-search");
        }
        await search.fill("Aatrox");
        await shot("g" + game + "-ban-return");
        await search.fill("");
        await id("new-series").click();
        await id("cancel-series").click();
        await expect(id("locks")).toContainText(String(played.length));
      }
      if (game === 2) {
        await expect(tile("Ahri")).toHaveCount(0);
        await search.fill("Aatrox");
        await tile("Aatrox").click();
        await id("game-1").click();
        await expect(id("pro-confirm")).toHaveCount(0);
        await expect(page.locator(".pro-pick select").first()).toBeDisabled();
        await shot("g1-review");
        await id("open-combo-bot").click();
        await expect(id("combo-badge")).toContainText("G1");
        await expect(page.locator(".game-title")).toContainText("Lantern Club");
        await expect(page.locator(".timeline")).toHaveAttribute("data-scope", "league");
        await shot("g1-reference");
        expect(existsSync(clock), `Synthetic clock fixture exists at ${clock}`).toBe(true);
        await id("link-recording").click();
        await id("recording-input").setInputFiles(clock);
        await expect(id("sync")).toBeEnabled();
        await id("sync-clock").fill("2:32");
        await id("sync").click();
        await id("lead-in").click();
        await expect.poll(() => id("recording").evaluate(el => (el as HTMLVideoElement).currentTime)).toBeCloseTo(68, 1);
        await shot("g1-reference-video");
        await id("scene-back").click();
        await id("resume").click();
        await expect(id("pro-preview")).toHaveAttribute("data-empty", "false");
        await id("mode-free").click();
        await id("mode-pro").click();
        await page.locator(".locale-switch").click();
        await page.locator(".locale-switch").click();
        const old = await opponent.inputValue();
        const other = (await opponent.locator("option").evaluateAll(list => list.map(e => (e as HTMLOptionElement).value))).find(v => v && v !== old)!;
        await opponent.selectOption(other);
        await expect(id("format-1")).toHaveAttribute("aria-pressed", "true");
        await opponent.selectOption(old);
        await expect(search).toHaveValue("Aatrox");
        await id("pro-confirm").click();
        await id("pro-undo").click();
        await expect(id("ban-count")).toHaveText("0");
        await expect(id("locks")).toContainText("10");
        await search.fill("");
      }
      if (game === 3) {
        for (const width of [390, 360, 1440, 1280]) {
          await page.setViewportSize({ width, height: width === 1440 ? 900 : width === 1280 ? 720 : 844 });
          await fit();
          await shot("g3-" + width, width < 500);
        }
      }
      const cursor = newCursor();
      const top = await board.locator(".tile").first().evaluate(e => e.getBoundingClientRect().top);
      for (let turn = 1; turn <= 20; turn++) {
        const team = (await id("pro-now").getAttribute("data-team")) as "ours" | "theirs";
        const pick = (await id("pro-now").getAttribute("data-kind")) === "pick";
        const slot = pick ? plan[team][cursor[team]++]! : null;
        const name = slot ? (game === 1 ? slot[0] : others[played.length - 10]!) : plan.bans[cursor.ban++]!;
        if (turn === 7 && game > 1) {
          await search.fill("Lulu");
          await expect(tile("Lulu")).toHaveAttribute("aria-disabled", "true");
          await search.fill("");
        }
        if ([1, 8, 9, 13, 17, 20].includes(turn)) expect(await seenProblems(board, { practiceRowTop: top }), game + "/" + turn).toEqual([]);
        await search.fill(name);
        await tile(name).click();
        if (slot) {
          expect(played).not.toContain(name);
          played.push(name);
          await page.locator('.pro-lane-choice [data-position="' + slot[1] + '"]').click();
        }
        await search.fill("");
        if (game === 2 && turn === 7) {
          await expect(id("pro-note")).toHaveText(locale === "ko" ? "가상 경기 표본 없음" : "No sample games");
          await shot("g2-unsampled");
        }
        if (turn === 8 || turn === 9) {
          expect(await seenProblems(board, { practiceRowTop: top }), "preview " + game + "/" + turn).toEqual([]);
          if (turn === 8) await shot("g" + game + "-run");
          if (turn === 9 && game === 1) {
            await page.setViewportSize({ width: 1440, height: 900 });
            await shot("g1-run-1440");
            await page.setViewportSize({ width: 1280, height: 720 });
          }
        }
        await id("pro-confirm").click();
        await expect(board).toHaveAttribute("data-played", String(turn));
        await expect(id("remaining")).toHaveText(String(173 - (game - 1) * 10 - turn));
      }
      await expect(id("ban-count")).toHaveText("10");
      await expect(id("pick-count")).toHaveText("10");
      if (game > 1) await expect(id("open-combo-top")).toHaveAttribute("aria-disabled", "true");
      if (game === 1) await shot("g1-complete", true);
      if (game < length) await id("next-game").click();
    }
    await expect(id("next-game")).toHaveCount(0);
    await expect(id("summary").locator(".face")).toHaveCount(10 * length);
    await page.setViewportSize({ width: 1440, height: 900 });
    await shot("results-1440");
    await shot("results", true);
    await id("game-1").click();
    await id("open-combo-bot").click();
    await expect(id("sync-anchor")).toContainText("2:32");
    await id("scene-back").click();
    await id("open-combo-top").click();
    await expect(id("recording")).toHaveCount(0);
    await expect(page.locator(".timeline")).toHaveAttribute("data-scope", "opponent");
    await id("scene-back").click();
    await id("resume").click();
    await expect(id("summary")).toBeVisible();
    await id("new-series").click();
    await id("start-series").click();
    await expect(id("remaining")).toHaveText("173");
    await expect(id("series")).toHaveAttribute("data-game", "1");
    expect(requests).toEqual([]);
    expect(errors).toEqual([]);
    console.log(locale, length * 20, "turns,", played.length, "distinct picks, 0 external requests");
  });
}

