import { mkdirSync, readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { walkDemo } from "./support";

// The offline demo inside a restricted iframe: <iframe sandbox="allow-scripts">, served from localhost.
// Such a frame has an opaque origin (no browser storage) and no `allow-forms`, so the browser refuses to submit any
// <form>, which once left "Save memo" doing nothing. The demo must still save a memo in memory, reopen it, say clearly that
// a reload loses it, and send nothing anywhere, through the whole path: lane compare, board, League reference scene, memo.
// Run through `npm run demo:verify`, which sets:
//   DEMO_FILE       the demo to open (required)
//   DEMO_SHOTS_DIR  optional folder for Korean captures of the restricted frame
const demoFile = process.env.DEMO_FILE;
const shotsDir = process.env.DEMO_SHOTS_DIR;

const hostPage = (sandbox: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Frame host</title>
<style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%}</style></head>
<body><iframe id="demo" title="Offline demo" sandbox="${sandbox}" src="/demo.html"></iframe></body></html>`;

let server: Server;
let origin = "";
const served: string[] = [];

test.beforeAll(async () => {
  expect(demoFile, "DEMO_FILE names the demo to open").toBeTruthy();
  const demo = readFileSync(path.resolve(demoFile!));
  server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    served.push(url.pathname);
    if (url.pathname === "/host.html") {
      // The permissions of the frame come from the query: `?sandbox=allow-scripts` is the restricted one.
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(hostPage(url.searchParams.get("sandbox") ?? "allow-scripts"));
    } else if (url.pathname === "/demo.html") {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(demo);
    } else {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://localhost:${(server.address() as AddressInfo).port}`;
});

test.afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

test("a memo is saved in memory and reopened inside an iframe with sandbox=allow-scripts, and a reload loses it with a clear warning", async ({
  page,
  context,
}) => {
  const seen: string[] = [];
  const problems: string[] = [];
  const blocked: string[] = [];
  await context.route("**/*", (route) => {
    const target = new URL(route.request().url());
    if (target.origin === origin || target.protocol === "data:") return route.continue();
    blocked.push(target.href);
    return route.abort();
  });
  page.on("request", (request) => seen.push(request.url()));
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") problems.push(`${message.type()}: ${message.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  page.on("requestfailed", (request) => problems.push(`requestfailed: ${request.url()}`));

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${origin}/host.html?sandbox=allow-scripts`);
  const app = page.frameLocator("#demo");
  await expect(app.getByRole("heading", { level: 1, name: "Which lane does their jungler visit most?" })).toBeVisible();

  // The frame really is the restricted one: an opaque origin, and browser storage refuses to open.
  const frame = page.frames().find((candidate) => candidate.url().endsWith("/demo.html"))!;
  expect(await frame.evaluate(() => window.origin)).toBe("null");
  expect(
    await frame.evaluate(() => {
      try {
        void window.localStorage;
        return "available";
      } catch (error) {
        return (error as Error).name;
      }
    }),
  ).toBe("SecurityError");
  // Portraits and the map are inside the file, so they show in the frame without a request.
  await expect(app.locator('.face[data-portrait="yes"]').first()).toBeVisible();

  // The warning stands where memos are saved, from the first moment: in English first, then in Korean when the language is switched.
  const notice = app.getByTestId("memory-only-note");
  await app.locator('.screen-nav .tab[data-screen="scene"]').click();
  await expect(notice).toContainText("disappear when you reload");
  await app.locator(".locale-switch").click();
  await expect(notice).toContainText("새로고침");
  await app.locator('.screen-nav .tab[data-screen="lanes"]').click();
  await expect(app.getByRole("heading", { level: 1 })).toHaveText("상대 정글러는 어느 라인에 자주 왔나?");

  // The whole path in Korean, with the explicit Save button of the memo (a form could not be submitted here).
  const text = "제한된 프레임에서 저장한 메모: 룰루가 3:42 다이브를 받아내요.";
  await walkDemo(app, "ko", text, /이 화면의 메모리에만 저장했어요.*새로고침/);
  const memo = app.locator(".memo-item");
  await expect(memo).toHaveCount(1);
  await expect(memo).toContainText(text);
  await expect(memo).toContainText("리그 참고");
  await expect(memo).toContainText("Delta Drift vs Lantern Club · 패치 26.19 · 1세트 · 장면 4:18");
  await expect(notice).toContainText("새로고침"); // still there after reopening, not replaced by the reopen message
  if (shotsDir) {
    mkdirSync(shotsDir, { recursive: true });
    for (const size of [
      { width: 1440, height: 900 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(size);
      await page.screenshot({ path: path.join(shotsDir, `sandbox-frame-ko-memo-${size.width}x${size.height}.png`) });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
  }


  // The save message names the memory: it is not stored anywhere.
  await app.locator("#memo-text").fill("키보드로 저장한 두 번째 메모");
  await app.locator(".memo button").focus();
  await page.keyboard.press("Enter");
  await expect(app.locator(".memo-item")).toHaveCount(2);
  await expect(app.locator(".memo .saved")).toContainText("이 화면의 메모리에만 저장했어요");
  await expect(app.locator(".memo .saved")).toContainText("새로고침");

  // A reload loses the memos (nothing could be stored), and says so; the language falls back to English for the same reason.
  await page.reload();
  await expect(app.getByRole("heading", { level: 1, name: "Which lane does their jungler visit most?" })).toBeVisible();
  await app.locator('.screen-nav .tab[data-screen="scene"]').click();
  await expect(app.locator(".memo-item")).toHaveCount(0);
  await expect(app.locator(".memo-empty")).toBeVisible();
  await expect(app.getByTestId("memory-only-note")).toContainText("disappear when you reload");

  // Nothing but the two documents was requested, and nothing logged an error or a refused form.
  expect(blocked, "nothing outside the local test server was requested").toEqual([]);
  expect(seen.filter((address) => !address.startsWith("data:") && new URL(address).origin !== origin), "every request went to the test server").toEqual([]);
  expect([...new Set(served)].sort(), "the test server served only the host page and the demo").toEqual(["/demo.html", "/host.html"]);
  expect(problems.filter((line) => /form submission|allow-forms/i.test(line)), "no refused form submission").toEqual([]);
  expect(problems, "nothing logged as an error or warning").toEqual([]);
});

test("when the frame may use its own storage (allow-same-origin) the same memo is stored and survives a reload, with no warning", async ({
  page,
}) => {
  const problems: string[] = [];
  const seen: string[] = [];
  page.on("request", (request) => seen.push(request.url()));
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") problems.push(`${message.type()}: ${message.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));

  await page.goto(`${origin}/host.html?sandbox=${encodeURIComponent("allow-scripts allow-same-origin")}`);
  const app = page.frameLocator("#demo");
  await expect(app.getByRole("heading", { level: 1, name: "Which lane does their jungler visit most?" })).toBeVisible();
  await expect(app.getByTestId("memory-only-note")).toHaveCount(0);

  await walkDemo(app, "en", "Stored in the frame's own browser storage.", "Memo saved with the game and time shown above.");
  await expect(app.locator(".memo-item")).toHaveCount(1);
  await expect(app.getByTestId("memory-only-note")).toHaveCount(0);

  await page.reload();
  await app.locator('.screen-nav .tab[data-screen="scene"]').click();
  await expect(app.locator(".memo-item")).toHaveCount(1);
  await expect(app.getByTestId("memory-only-note")).toHaveCount(0);
  await app.locator(".memo-item .memo-actions button:not(.quiet)").first().click();
  await expect(app.locator(".map-clock")).toHaveText("4:18");

  expect(seen.filter((address) => !address.startsWith("data:") && new URL(address).origin !== origin), "every request went to the test server").toEqual([]);
  // The one thing logged is Chrome's own remark about this test page's <iframe sandbox="allow-scripts allow-same-origin">.
  const fromTheApp = problems.filter((line) => !/can escape its sandboxing/.test(line));
  expect(fromTheApp, "nothing else logged as an error or warning").toEqual([]);
});
