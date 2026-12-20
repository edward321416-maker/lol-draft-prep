// Tests authored by Junie.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { localDataPlugin } from "./vitePlugin.ts";

const repo = process.cwd();
const example = JSON.parse(readFileSync(path.join(repo, "schema", "examples", "virtual-game.example.json"), "utf8"));
let work = "";

function makeWork() {
  work = mkdtempSync(path.join(tmpdir(), "junie-provider-"));
  return work;
}

afterEach(() => {
  if (work) rmSync(work, { recursive: true, force: true });
  work = "";
});

type Middleware = (req: { url: string }, res: unknown, next: () => void) => void;

function middleware(dataDir: string | undefined, preview = false): Middleware {
  const plugin = localDataPlugin(dataDir);
  const hook = preview ? plugin.configurePreviewServer : plugin.configureServer;
  let handler: Middleware | undefined;
  const server = {
    config: { logger: { info: () => {} } },
    middlewares: { use: (fn: Middleware) => { handler = fn; } },
  };
  const configure = typeof hook === "function" ? hook : hook?.handler;
  if (!configure) throw new Error("Missing middleware hook");
  (configure as (server: unknown) => void)(server);
  if (!handler) throw new Error("Missing middleware");
  return handler;
}

function request(handler: Middleware, url: string) {
  return new Promise<{ status: number; body: any; headers: Record<string, string> }>((resolve) => {
    const headers: Record<string, string> = {};
    const response = {
      statusCode: 0,
      setHeader: (name: string, value: string) => { headers[name] = value; },
      end: (body: string) => resolve({ status: response.statusCode, body: JSON.parse(body), headers }),
    };
    handler({ url }, response, () => { throw new Error("Request was not handled"); });
  });
}

describe("local source provider", () => {
  it.each([false, true])("reports the validated virtual games through the middleware (preview: %s)", async (preview) => {
    const dir = makeWork();
    writeFileSync(path.join(dir, "valid.json"), JSON.stringify(example));
    writeFileSync(path.join(dir, "invalid.json"), JSON.stringify({ ...example, patch: "invalid", source: { ...example.source, provider: "other" } }));
    const handler = middleware(dir, preview);

    const source = await request(handler, "/api/source?fresh=1");
    expect(source.status).toBe(200);
    expect(source.headers["cache-control"]).toBe("no-store");
    expect(source.body).toMatchObject({ kind: "local", provider: "virtual", games: 1, skipped: 1 });
    const games = await request(handler, "/api/games");
    expect(games.body).toMatchObject({ games: [example], skipped: 1 });
  });

  it("reports a GRID-labelled example through the middleware", async () => {
    const dir = makeWork();
    writeFileSync(path.join(dir, "valid.json"), JSON.stringify({ ...example, source: { ...example.source, provider: "grid" } }));
    expect((await request(middleware(dir), "/api/source")).body.provider).toBe("grid");
  });

  it("keeps fixture and missing-folder responses distinct", async () => {
    expect((await request(middleware(undefined), "/api/source")).body).toEqual({ kind: "fixture" });
    expect((await request(middleware(undefined), "/api/games")).status).toBe(404);
    expect((await request(middleware(path.join(makeWork(), "missing")), "/api/source")).status).toBe(500);
  });

  it("omits an ambiguous provider and updates the source when files change", async () => {
    const dir = makeWork();
    const handler = middleware(dir);
    const empty = await request(handler, "/api/source");
    expect(empty.body).toMatchObject({ kind: "local", games: 0, skipped: 0 });
    expect(empty.body).not.toHaveProperty("provider");
    writeFileSync(path.join(dir, "one.json"), JSON.stringify(example));
    expect((await request(handler, "/api/source")).body.provider).toBe("virtual");
    writeFileSync(path.join(dir, "two.json"), JSON.stringify({ ...example, gameId: "EXAMPLE-002", source: { ...example.source, provider: "virtual-alt" } }));
    const mixed = await request(handler, "/api/source");
    expect(mixed.body).toMatchObject({ kind: "local", games: 2, skipped: 0 });
    expect(mixed.body).not.toHaveProperty("provider");
  });

  it("writes the GRID provider into the static source manifest", () => {
    const dir = makeWork();
    const data = path.join(dir, "data");
    const out = path.join(dir, "out");
    mkdirSync(data);
    const first = { ...example, source: { ...example.source, provider: "grid" } };
    writeFileSync(path.join(data, "valid.json"), JSON.stringify(first));
    writeFileSync(path.join(data, "invalid.json"), JSON.stringify({ ...example, patch: "invalid", source: { ...example.source, provider: "other" } }));
    const result = spawnSync(process.execPath, [path.join(repo, "scripts", "build-site.mjs"), "--out", out, "--allow-skipped"], {
      cwd: repo,
      encoding: "utf8",
      env: { ...process.env, DRAFT_PREP_DATA_DIR: data },
    });
    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
    const source = JSON.parse(readFileSync(path.join(out, "api", "source.json"), "utf8"));
    expect(source).toMatchObject({ kind: "local", provider: "grid", games: 1, skipped: 1 });
    const games = JSON.parse(readFileSync(path.join(out, "api", "games.json"), "utf8"));
    expect(games).toMatchObject({ games: [first], skipped: 1 });
  }, 120_000);
});
