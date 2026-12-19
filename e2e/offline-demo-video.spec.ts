import { expect, test, type Locator } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";
import { seenProblems } from "./support";

// A deliberate mobile scene jump is the only case where a page scroll is expected.
// Check the full intersection including clipping ancestors and hit-test the controls.
async function afterMobileJump(target: Locator) {
  await expect(target).toBeInViewport({ ratio: 1 });
  const exposed = await target.evaluate(el => {
    const box = el.getBoundingClientRect();
    return [box.left + 6, box.right - 6, (box.left + box.right) / 2].every(x =>
      [box.top + 6, box.bottom - 6, (box.top + box.bottom) / 2].every(y =>
        el.contains(document.elementFromPoint(x, y))));
  });
  expect(exposed).toBe(true);
}

const defaultClock = fileURLToPath(new URL("./fixtures/synthetic-clock.webm", import.meta.url));
const clock = process.env.VIDEO_TEST_FILE || defaultClock;
test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });

for (const locale of ["ko", "en", "sandbox"] as const) {
  test("local recording with synthetic clock · " + locale, async ({ page, context }) => {
    expect(existsSync(clock), `Synthetic clock fixture exists at ${clock}`).toBe(true);
    test.setTimeout(90_000);
    const external: string[] = [], errors: string[] = [];
    context.on("request", request => {
      if (!/^(data|blob|file):/.test(request.url())) external.push(request.url());
    });
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => { if (/synthetic-clock|reject-file/i.test(m.text())) errors.push("file name logged"); });
    await context.setOffline(true);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.addInitScript(lang => {
      const live = new Set<string>();
      const add = URL.createObjectURL.bind(URL), remove = URL.revokeObjectURL.bind(URL);
      URL.createObjectURL = file => { const url = add(file); live.add(url); return url; };
      URL.revokeObjectURL = url => { live.delete(url); remove(url); };
      Object.assign(window, { live });
      const scroll = window.scrollBy.bind(window);
      window.scrollBy = (...args: [ScrollToOptions?] | [number, number]) => {
        document.documentElement.dataset.scrollCalls = String(Number(document.documentElement.dataset.scrollCalls ?? 0) + 1);
        if (args.length === 2) scroll(args[0], args[1]);
        else scroll(args[0]);
      };
      if (lang !== "sandbox") localStorage.setItem("cloud9-draft-prep.demo.locale", lang);
    }, locale);
    if (locale === "sandbox") {
      await page.setContent('<style>body{margin:0}iframe{width:100vw;height:100vh;border:0}</style><iframe sandbox="allow-scripts"></iframe>');
      await page.locator("iframe").evaluate((frame, html) => { (frame as HTMLIFrameElement).srcdoc = html; }, readFileSync(process.env.DEMO_FILE!, "utf8"));
      await page.frameLocator("iframe").locator(".lane-column").first().waitFor();
    } else await page.goto(pathToFileURL(process.env.DEMO_FILE!).href);
    const app = locale === "sandbox" ? page.frames().find(f => f.url() === "about:srcdoc")! : page.mainFrame();
    if (locale === "sandbox") expect(await app.evaluate(() => window.origin)).toBe("null");
    const urls = () => app.evaluate(() => (window as Window & { live?: Set<string> }).live?.size);
    const id = (key: string) => app.getByTestId(key);
    const video = id("recording");
    const shot = async (key: string, fullPage = false) => {
      expect(await app.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), key).toBe(0);
      if (process.env.VIDEO_SHOTS) await page.screenshot({ path: join(process.env.VIDEO_SHOTS, locale + "-video-" + key + ".png"), fullPage });
    };
    const select = async () => {
      const choose = page.waitForEvent("filechooser");
      await id("choose-recording").click();
      await (await choose).setFiles(clock!);
      await expect(app.locator("dialog[open]")).toHaveCount(0);
      await expect.poll(() => video.evaluate(e => (e as HTMLVideoElement).readyState)).toBeGreaterThanOrEqual(2);
      await expect.poll(urls).toBe(1);
    };
    const time = async (seconds: number) => {
      await expect.poll(() => video.evaluate(e => { const v = e as HTMLVideoElement; return v.paused && !v.seeking ? v.currentTime : -1; })).toBeCloseTo(seconds, 1);
    };
    const seek = async (seconds: number) => {
      await video.evaluate((e, seconds) => { const v = e as HTMLVideoElement; v.pause(); v.currentTime = seconds; }, seconds);
      await time(seconds);
    };
    const sync = async (text: string) => { await id("sync-clock").fill(text); await id("sync").click(); };
    const play = async () => {
      const before = await video.evaluate(e => (e as HTMLVideoElement).currentTime);
      await video.focus();
      await video.press("Space");
      await expect.poll(() => video.evaluate(e => (e as HTMLVideoElement).currentTime)).toBeGreaterThan(before + 0.15);
      await expect(id("sync")).toBeDisabled();
    };
    await app.locator('.screen-nav [data-screen="board"]').click();
    await app.locator('.tile[data-champion="Lulu"]').click();
    await id("open-scene").click();
    await id("go-first").click();
    await id("next-observation").click();
    await expect(app.locator(".map-clock")).toHaveText("4:18");
    await expect(video).toHaveCount(0);
    expect(await seenProblems(app.locator('.event[data-time="258"]'))).toEqual([]);
    await shot("before-1280");
    await id("go-first").click();
    await id("link-recording").click();
    await shot("assign");
    await id("recording-input").setInputFiles({ name: "reject-file.rofl", mimeType: "application/octet-stream", buffer: Buffer.from("test") });
    await expect(app.locator("dialog[open] [role=alert]")).toContainText(".rofl");
    await id("cancel-recording").click();
    await expect(video).toHaveCount(0);
    await id("link-recording").click();
    await select();
    await time(0);
    await expect(app.locator(".rail-controls .play")).toHaveCount(0);
    await shot("connected");
    await sync("3:70");
    await expect(id("sync-anchor")).toHaveCount(0);
    await sync("2:32");
    await id("go-first").click();
    await time(70);
    await id("lead-in").click();
    await time(60);
    await seek(0);
    await play();
    await video.press("Space");
    await expect(id("sync")).toBeEnabled();
    await seek(70);
    await sync("3:70");
    await expect(id("sync-anchor")).toContainText("2:32");
    await sync("3:42");
    await expect(id("sync-anchor")).toContainText("1:10");
    await expect(id("sync-anchor")).toContainText("3:42");
    await shot("anchor");
    await id("lead-in").click();
    await time(60);
    await expect(id("game-time")).toContainText("3:32");
    await expect(id("fixed-record")).toContainText("3:42");
    await shot("lead-1280");
    await id("go-first").click();
    await time(70);
    await app.locator('.event[data-time="258"]').click();
    await time(106);
    await expect(id("game-time")).toContainText("4:18");
    await expect(id("memo-attached")).toContainText("4:18");
    for (const target of [video, id("sync"), id("lead-in"), id("go-first"), app.locator('.event[data-time="258"]')]) {
      expect(await seenProblems(target)).toEqual([]);
    }
    expect(await app.evaluate(() => window.scrollY)).toBe(0);
    await expect(app.locator(".verdict")).toHaveText(locale === "ko"
      ? "참고 경기 · 정글러(니달리) 관여 시각 3:42, 4:18"
      : "Reference game · Jungler (Nidalee) involved at 3:42, 4:18");
    await expect(id("zoom-toggle")).toHaveText(locale === "ko" ? "지도 확대" : "Zoom map");
    await shot("last-1280");
    await id("zoom-toggle").click();
    await expect(id("view-map")).toHaveAttribute("aria-pressed", "true");
    await expect(id("map-zoom-note")).toBeVisible();
    await expect(video).toBeHidden();
    await shot("zoom-map");
    await id("zoom-toggle").click();
    await id("view-video").click();
    await id("prev-observation").click();
    await time(70);
    await id("next-observation").click();
    await time(106);
    await play();
    await id("view-map").click();
    await expect(video).toBeHidden();
    expect(await video.evaluate(e => (e as HTMLVideoElement).paused)).toBe(true);
    await id("view-video").click();
    await id("jump-record").click();
    await time(106);
    if (locale !== "sandbox") {
      for (const width of [1440, 390, 360]) {
        await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
        await shot("last-" + width, width < 500);
        if (width === 390 || width === 360) {
          const event = (t: number) => app.locator('.event[data-time="' + t + '"]');
          for (const [record, position] of [[222, 70], [258, 106]] as const) {
            await event(record).scrollIntoViewIfNeeded();
            await event(record).click();
            await time(position);
            await afterMobileJump(video);
            await afterMobileJump(id("sync"));
            const rect = await video.boundingBox();
            console.log(locale, width, record, "player top & bottom", rect!.y, rect!.y + rect!.height);
            await shot("jump-" + record + "-" + width);
            await expect(event(record)).toBeFocused();
            const scroll = await app.evaluate(() => window.scrollY);
            await app.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
            expect(await app.evaluate(() => window.scrollY)).toBe(scroll);
          }
          await id("lead-in").click();
          await time(60);
          await afterMobileJump(video);
          await shot("lead-" + width);
          await id("view-map").click();
          await event(258).scrollIntoViewIfNeeded();
          await event(258).focus();
          const calls = () => app.evaluate(() => document.documentElement.dataset.scrollCalls);
          const beforeMap = await calls();
          await event(258).press("Enter");
          await expect(id("view-map")).toHaveAttribute("aria-pressed", "true");
          // A change of record can reflow the card above the list. The app must never
          // request a scroll while on the map, and the active row stays fully readable.
          await afterMobileJump(event(258));
          await expect(event(258)).toBeFocused();
          const mapScroll = await app.evaluate(() => window.scrollY);
          await event(258).press("Enter");
          expect(await app.evaluate(() => window.scrollY)).toBe(mapScroll);
          expect(await calls()).toBe(beforeMap);
          await expect(app.locator(".map-clock")).toHaveText("4:18");
          await id("view-video").click();
          await time(106);
          await seek(105);
          await sync("3:42");
          await event(258).click();
          await expect(app.locator(".video-missing")).toBeVisible();
          await afterMobileJump(app.locator(".video-missing"));
          await shot("outside-" + width);
          await id("inspect-file").click();
          await seek(70);
          await sync("3:42");
          await id("jump-record").click();
          await time(106);
        }
        if (width === 390) {
          await id("view-map").click();
          await expect(app.locator(".map")).toBeVisible();
          await shot("map-390", true);
          await id("view-video").click();
        }
      }
      await page.setViewportSize({ width: 1280, height: 720 });
    }
    await seek(5);
    await sync("3:42");
    await id("lead-in").click();
    await expect(app.locator(".video-missing")).toBeVisible();
    await expect(video).toBeHidden();
    await shot("short");
    await id("go-first").click();
    await time(5);
    await seek(100);
    await sync("3:42");
    await id("next-observation").click();
    await expect(app.locator(".video-missing")).toBeVisible();
    await expect(video).toBeHidden();
    await id("inspect-file").click();
    await seek(70);
    await sync("3:42");
    await id("jump-record").click();
    await time(106);
    await id("link-recording").click();
    await id("recording-input").setInputFiles({ name: "reject-file.webm", mimeType: "video/webm", buffer: Buffer.from("bad") });
    await expect(app.locator("dialog[open] [role=alert]")).toBeVisible();
    await id("cancel-recording").click();
    await time(106);
    await expect.poll(urls).toBe(1);
    await app.locator("#memo-text").fill("synthetic marker");
    const games = app.locator("#evidence-game-select");
    const previousGame = await games.inputValue();
    const anotherGame = (await games.locator("option").evaluateAll(list => list.map(e => (e as HTMLOptionElement).value))).find(v => v !== previousGame)!;
    await games.selectOption(anotherGame);
    await expect(video).toHaveCount(0);
    await expect(app.locator("#memo-text")).toHaveValue("");
    await games.selectOption(previousGame);
    await expect(app.locator("#memo-text")).toHaveValue("synthetic marker");
    await expect(id("sync-anchor")).toContainText("1:10");
    await id("go-first").click();
    await time(70);
    const old = await video.elementHandle();
    await play();
    const active = await app.locator('.candidate-chip[aria-pressed=true]').getAttribute("data-slot");
    await app.locator('.candidate-chip[aria-pressed=false]').click();
    await expect(video).toHaveCount(0);
    await expect.poll(urls).toBe(0);
    expect(await old!.evaluate(e => (e as HTMLVideoElement).paused && !e.getAttribute("src"))).toBe(true);
    await app.locator('.candidate-chip[data-slot="' + active + '"]').click();
    await expect(id("sync-anchor")).toContainText("3:42");
    await id("go-first").click();
    await time(70);
    await id("scene-back").click();
    await expect.poll(urls).toBe(0);
    await id("open-scene").click();
    await expect(id("sync-anchor")).toContainText("1:10");
    await id("link-recording").click();
    await select();
    await time(0);
    await expect(id("sync-anchor")).toHaveCount(0);
    await id("link-recording").click();
    await id("unlink").click();
    await expect(video).toHaveCount(0);
    await expect.poll(urls).toBe(0);
    await expect(app.locator(".rail-controls .play")).toBeVisible();
    if (locale !== "sandbox") {
      await id("link-recording").click();
      await select();
      expect(await app.evaluate(() => JSON.stringify(localStorage))).not.toMatch(/synthetic-clock|blob:|webm/i);
      let warned = false;
      page.once("dialog", async dialog => {
        warned = dialog.type() === "beforeunload";
        await dialog.accept();
      });
      await page.reload();
      expect(warned).toBe(true);
      await app.locator('.screen-nav [data-screen="board"]').click();
      await app.locator('.tile[data-champion="Lulu"]').click();
      await id("open-scene").click();
      await expect(id("link-recording")).toBeVisible();
      await expect(video).toHaveCount(0);
    }
    expect(external).toEqual([]);
    expect(errors).toEqual([]);
    console.log(locale, "file 70 = game 222, lead 60, final 106, external requests 0, active URLs after detach 0");
  });
}

