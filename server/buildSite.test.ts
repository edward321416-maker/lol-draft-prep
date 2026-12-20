import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { validateOutDir } from "../scripts/out-guard.mjs";

// scripts/build-site.mjs, the static real-data site: what it refuses, and what a build of one small record leaves behind.
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const script = path.join(repo, "scripts", "build-site.mjs");
let work: string;
let dataDir: string;

function run(args: string[], env: Record<string, string | undefined>, cwd = repo) {
  const result = spawnSync(process.execPath, [script, ...args], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, DRAFT_PREP_DATA_DIR: undefined, ...env },
  });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

beforeAll(() => {
  work = mkdtempSync(path.join(tmpdir(), "draft-prep-site-test-"));
  dataDir = path.join(work, "data");
  mkdirSync(dataDir);
  copyFileSync(path.join(repo, "schema", "examples", "virtual-game.example.json"), path.join(dataDir, "one-game.json"));
});
afterAll(() => rmSync(work, { recursive: true, force: true }));

describe("npm run build:site", () => {
  it("needs DRAFT_PREP_DATA_DIR and says why", () => {
    const result = run(["--out", path.join(work, "never")], {});
    expect(result.status).toBe(1);
    expect(result.output).toContain("DRAFT_PREP_DATA_DIR is not set");
  });

  it("refuses a base path that is not a sub-path and arguments it does not know", () => {
    expect(run(["--base", "lol-draft-prep"], { DRAFT_PREP_DATA_DIR: dataDir }).status).toBe(1);
    expect(run(["--publish"], { DRAFT_PREP_DATA_DIR: dataDir }).output).toContain("Unknown argument");
  });

  it("does not empty a folder that is not an earlier site", () => {
    const folder = path.join(work, "precious");
    mkdirSync(folder);
    writeFileSync(path.join(folder, "notes.txt"), "keep me");
    const result = run(["--out", folder], { DRAFT_PREP_DATA_DIR: dataDir });
    expect(result.status).toBe(1);
    expect(result.output).toContain("not empty");
    expect(readFileSync(path.join(folder, "notes.txt"), "utf8")).toBe("keep me");
  });

  it("stops when the folder holds no valid record", () => {
    const empty = path.join(work, "no-records");
    mkdirSync(empty);
    writeFileSync(path.join(empty, "broken.json"), "{}");
    const result = run(["--out", path.join(work, "out-none")], { DRAFT_PREP_DATA_DIR: empty });
    expect(result.status).toBe(1);
    expect(result.output).toContain("No valid game record");
  });

  it("stops when a record had to be left out, unless told to go on", () => {
    const mixed = path.join(work, "mixed");
    mkdirSync(mixed);
    copyFileSync(path.join(dataDir, "one-game.json"), path.join(mixed, "good.json"));
    writeFileSync(path.join(mixed, "broken.json"), "{}");
    const result = run(["--out", path.join(work, "out-mixed")], { DRAFT_PREP_DATA_DIR: mixed });
    expect(result.status).toBe(1);
    expect(result.output).toContain("--allow-skipped");
  });

  it("refuses --out pointing at the repo root, a parent folder, or any path inside the repo outside site-dist", () => {
    const newInside = path.join(repo, "unignored-site-out-test");
    const docsSite = path.join(repo, "docs", "site");
    const prefixTrick = path.join(repo, "site-dist-other");
    const parentDir = path.dirname(repo);
    const swapCase = (value: string) =>
      value.replace(/[A-Za-z]/g, (ch) => (ch === ch.toLowerCase() ? ch.toUpperCase() : ch.toLowerCase()));

    for (const target of [newInside, docsSite, "docs/site", prefixTrick]) {
      const result = run(["--out", target], { DRAFT_PREP_DATA_DIR: dataDir });
      expect(result.status, target).toBe(1);
      expect(result.output, target).toContain("site-dist/");
    }
    expect(existsSync(newInside)).toBe(false);
    expect(existsSync(docsSite)).toBe(false);
    expect(existsSync(prefixTrick)).toBe(false);

    for (const target of [repo, parentDir]) {
      const result = run(["--out", target], { DRAFT_PREP_DATA_DIR: dataDir });
      expect(result.status, target).toBe(1);
      expect(result.output, target).toContain("must not be the repository or one of its parents");
    }

    if (process.platform === "win32") {
      for (const target of [swapCase(newInside), swapCase(docsSite), swapCase(repo), swapCase(parentDir)]) {
        const result = run(["--out", target], { DRAFT_PREP_DATA_DIR: dataDir });
        expect(result.status, target).toBe(1);
      }
      expect(existsSync(newInside)).toBe(false);
      expect(existsSync(docsSite)).toBe(false);
    }
  });

  it("refuses aliased paths (extended-length, UNC, trailing dot, junctions, junction cwd) and accepts site-dist and external paths", () => {
    const outsidePath = path.join(work, "external-site-out");
    expect(validateOutDir(repo, path.join(repo, "site-dist"))).toMatchObject({ ok: true });
    expect(validateOutDir(repo, "site-dist", repo)).toMatchObject({ ok: true });
    expect(validateOutDir(repo, path.join(repo, "site-dist", "preview"))).toMatchObject({ ok: true });
    expect(validateOutDir(repo, outsidePath)).toMatchObject({ ok: true });

    // Extended-length (\\?\, \\.\) and UNC paths are refused outright.
    for (const bad of [
      `\\\\?\\${repo}`,
      `\\\\?\\${path.join(repo, "docs", "site")}`,
      `\\\\.\\${repo}`,
      "\\\\localhost\\d$\\site-out",
      "//localhost/d$/site-out",
    ]) {
      const checked = validateOutDir(repo, bad);
      expect(checked.ok, bad).toBe(false);
      expect(run(["--out", bad], { DRAFT_PREP_DATA_DIR: dataDir }).status, bad).toBe(1);
    }

    if (process.platform === "win32") {
      // Trailing-dot and trailing-space aliases on Windows are refused.
      for (const bad of [`${repo}.`, path.join(`${repo}.`, "docs", "site"), `${repo} `, path.join(`${repo} `, "out")]) {
        const checked = validateOutDir(repo, bad);
        expect(checked.ok, bad).toBe(false);
        expect(run(["--out", bad], { DRAFT_PREP_DATA_DIR: dataDir }).status, bad).toBe(1);
      }

      // Real junction outside the repo pointing into the repo (and a relative --out run from that junction cwd).
      const junctionToRepo = path.join(work, "repo-junction");
      const junctionToDocs = path.join(work, "docs-junction");
      const fakeRepo = path.join(work, "fake-repo");
      const fakeSrc = path.join(fakeRepo, "src");
      const fakeSiteDist = path.join(fakeRepo, "site-dist");
      mkdirSync(fakeSrc, { recursive: true });
      symlinkSync(repo, junctionToRepo, "junction");
      symlinkSync(path.join(repo, "docs"), junctionToDocs, "junction");
      symlinkSync(fakeSrc, fakeSiteDist, "junction");
      try {
        expect(validateOutDir(repo, junctionToRepo).ok).toBe(false);
        expect(validateOutDir(repo, path.join(junctionToRepo, "new-dir")).ok).toBe(false);
        expect(validateOutDir(repo, path.join(junctionToDocs, "site")).ok).toBe(false);
        expect(validateOutDir(repo, "docs/site", junctionToRepo).ok).toBe(false);
        expect(validateOutDir(repo, "site-dist", junctionToRepo).ok).toBe(true);

        // End-to-end CLI invocation from the junction cwd with a relative --out must fail without creating files.
        const cliFromJunction = run(["--out", "docs/site"], { DRAFT_PREP_DATA_DIR: dataDir }, junctionToRepo);
        expect(cliFromJunction.status).toBe(1);
        expect(cliFromJunction.output).toContain("site-dist/");
        expect(existsSync(path.join(repo, "docs", "site"))).toBe(false);

        // A site-dist that is itself a junction to elsewhere inside a repo must be refused after canonicalising.
        expect(validateOutDir(fakeRepo, fakeSiteDist).ok).toBe(false);
        expect(validateOutDir(fakeRepo, path.join(fakeSiteDist, "sub")).ok).toBe(false);
      } finally {
        for (const link of [junctionToRepo, junctionToDocs, fakeSiteDist]) {
          try {
            unlinkSync(link);
          } catch {
            rmSync(link, { recursive: false, force: true });
          }
        }
      }
    }
  });

  it("writes the app, the two data files and the three notices, and nothing else; the notices tell where the games come from", () => {
    const out = path.join(work, "site");
    const result = run(["--out", out, "--base", "/some-site/"], { DRAFT_PREP_DATA_DIR: dataDir });
    expect(result.output).toContain("1 game, 0 skipped");
    expect(result.status).toBe(0);

    const top = readdirSync(out).sort();
    expect(top).toEqual(["LICENSE", "RIOT-NOTICE.txt", "THIRD-PARTY-NOTICES.txt", "api", "assets", "index.html"]);
    expect(readdirSync(path.join(out, "api")).sort()).toEqual(["games.json", "source.json"]);

    const source = JSON.parse(readFileSync(path.join(out, "api", "source.json"), "utf8"));
    expect(source).toMatchObject({ kind: "local", games: 1, skipped: 0, coverage: { teams: 2, leagues: expect.any(Array) } });
    expect(JSON.parse(readFileSync(path.join(out, "api", "games.json"), "utf8")).games).toHaveLength(1);

    const html = readFileSync(path.join(out, "index.html"), "utf8");
    expect(html).toContain("/some-site/assets/");
    const riot = readFileSync(path.join(out, "RIOT-NOTICE.txt"), "utf8");
    expect(riot).toContain("GRID esports data provided to Cloud9 x JetBrains hackathon participants");
    expect(riot).toContain("The raw GRID files are not published.");
    expect(riot).not.toMatch(/virtual/i);
    expect(readFileSync(path.join(out, "THIRD-PARTY-NOTICES.txt"), "utf8")).toContain("=== vite ");

    // The app reads its data from the two files, not from the dev-server routes.
    const scripts = readdirSync(path.join(out, "assets")).filter((name) => name.endsWith(".js"));
    const code = scripts.map((name) => readFileSync(path.join(out, "assets", name), "utf8")).join("\n");
    expect(code).toContain("api/");
    expect(code).toContain(".json");

    // A second run replaces an earlier site without complaint.
    expect(run(["--out", out, "--base", "/some-site/"], { DRAFT_PREP_DATA_DIR: dataDir }).status).toBe(0);
  }, 120_000);
});
