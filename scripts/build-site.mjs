// Builds the static real-data site: the app and its derived game records as plain files, for a static host such as
// GitHub Pages (a project site lives under a sub-path, so the base path matters).
//
//   DRAFT_PREP_DATA_DIR=<folder with the derived app-data .json> npm run build:site -- [--out <folder>] [--base /lol-draft-prep/] [--allow-skipped]
//
// What it does, in order:
//   1. Reads DRAFT_PREP_DATA_DIR (required; a .env file is not read) with the app's own loader (server/localData.ts),
//      which validates every record against schema/game-record.schema.json. It stops when no record is valid, and when any
//      record had to be left out (--allow-skipped builds anyway; the masthead then says how many were skipped).
//   2. Runs the production Vite build with the games taken from files instead of the dev-server endpoints: the records are
//      written as api/source.json (kind, counts, coverage) and api/games.json, and the app reads them from there
//      (the build sets __STATIC_DATA__; see src/data/source.ts). The footer and RIOT-NOTICE.txt then say the games come from
//      GRID data and that the raw GRID files are not published.
//   3. Checks the output holds only the app, the two data files and the three notice files.
//
// The output goes to ./site-dist (ignored by git) unless --out says otherwise. An existing folder is replaced only when
// it is empty or is an earlier site built by this script; anything else is left alone. Nothing is deployed, committed or
// uploaded, and no CI job runs this: publishing the folder is a separate, deliberate step.
// Preview the result with `npm run serve:site`.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describeCoverage } from "../src/data/coverage.ts";
import { en } from "../src/i18n/en.ts";
import { loadLocalGames } from "../server/localData.ts";
import { loadNotices } from "./notices.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const usage =
  "Usage: DRAFT_PREP_DATA_DIR=<folder with the derived app-data .json> npm run build:site -- [--out <folder>] [--base /lol-draft-prep/] [--allow-skipped]";

function fail(message) {
  console.error(message);
  process.exit(1);
}

function option(args, name) {
  const index = args.indexOf(name);
  if (index < 0) return undefined;
  const value = args[index + 1];
  if (!value || value.startsWith("--")) fail(`${name} needs a value.\n${usage}`);
  return value;
}

const args = process.argv.slice(2);
const known = new Set(["--out", "--base", "--allow-skipped"]);
for (const [index, arg] of args.entries()) {
  const isValue = index > 0 && ["--out", "--base"].includes(args[index - 1]);
  if (!isValue && !known.has(arg)) fail(`Unknown argument ${arg}.\n${usage}`);
}
const dataEnv = process.env.DRAFT_PREP_DATA_DIR?.trim();
if (!dataEnv) fail(`DRAFT_PREP_DATA_DIR is not set. The site is built from your derived game records, never from the virtual games.\n${usage}`);
const dataDir = path.resolve(dataEnv);
const base = option(args, "--base") ?? "/lol-draft-prep/";
if (!/^\/([\w.-]+\/)*$/.test(base)) fail(`--base must start and end with "/" (for example /lol-draft-prep/), got ${base}`);
const outDir = path.resolve(option(args, "--out") ?? path.join(repo, "site-dist"));
const allowSkipped = args.includes("--allow-skipped");

// Always guard --out against the repository tree, whether or not the folder exists yet (case-insensitively on Windows).
// Only paths outside the repository, or <repo>/site-dist (ignored by git) and subfolders under it, are allowed.
function checkOutDir(repoDir, targetDir) {
  const norm = (value) => (process.platform === "win32" ? path.resolve(value).toLowerCase() : path.resolve(value));
  const repoNorm = norm(repoDir);
  const outNorm = norm(targetDir);
  const isOutside = (rel) => rel === ".." || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel);

  const relFromRepo = path.relative(repoNorm, outNorm);
  const relToRepo = path.relative(outNorm, repoNorm);

  if (relFromRepo === "" || !isOutside(relToRepo)) {
    return "--out must not be the repository or one of its parents.";
  }
  if (!isOutside(relFromRepo)) {
    const inSiteDist = relFromRepo === "site-dist" || relFromRepo.startsWith(`site-dist${path.sep}`);
    if (!inSiteDist) {
      return `--out must be outside the repository or under site-dist/ (got ${targetDir}). Derived game data must not be written into the repository tree.`;
    }
  }
  return null;
}

const outProblem = checkOutDir(repo, outDir);
if (outProblem) fail(outProblem);

// An existing folder is emptied by the build, so it has to be empty or an earlier site of this script.
if (existsSync(outDir)) {
  if (!statSync(outDir).isDirectory()) fail(`${outDir} is not a folder.`);
  const entries = readdirSync(outDir);
  const earlierSite = existsSync(path.join(outDir, "index.html")) && existsSync(path.join(outDir, "api", "source.json"));
  if (entries.length > 0 && !earlierSite) fail(`${outDir} is not empty and is not a site built by this script. Choose a new or empty folder.`);
}

// 1. The records, checked by the app's own loader.
let loaded;
try {
  loaded = await loadLocalGames(dataDir);
} catch (error) {
  fail(`Could not read the data folder: ${error instanceof Error ? error.message : String(error)}`);
}
for (const problem of loaded.problems.slice(0, 10)) console.warn(`[build:site] ${problem}`);
if (loaded.games.length === 0) fail("No valid game record in the data folder; nothing to build.");
if (loaded.skipped > 0 && !allowSkipped) {
  fail(`${loaded.skipped} record(s) did not pass the schema or repeat a game id. Fix them, or pass --allow-skipped to build without them.`);
}
const coverage = describeCoverage(loaded.games);
const coveragePhrase = coverage ? en.footer.coverage(coverage) : "";
console.log(
  `[build:site] ${loaded.games.length} ${loaded.games.length === 1 ? "game" : "games"}, ${loaded.skipped} skipped${coveragePhrase ? `; ${coveragePhrase}` : ""}`,
);

// 2. The production build.
process.env.NODE_ENV = "production";
const { build } = await import("vite");
const { default: react } = await import("@vitejs/plugin-react");

const sitePlugin = {
  name: "draft-prep-static-site",
  apply: "build",
  generateBundle() {
    const notices = loadNotices(repo, { includeVitePreload: true, dataSource: { kind: "grid", coverage: coveragePhrase } });
    const emit = (fileName, source) => this.emitFile({ type: "asset", fileName, source });
    emit("api/source.json", JSON.stringify({ kind: "local", games: loaded.games.length, skipped: loaded.skipped, coverage }));
    emit("api/games.json", JSON.stringify({ games: loaded.games, skipped: loaded.skipped }));
    emit("LICENSE", `${notices.projectLicense}\n`);
    emit("THIRD-PARTY-NOTICES.txt", `${notices.thirdPartyNotices}\n`);
    emit("RIOT-NOTICE.txt", `${notices.riotNotice}\n`);
  },
};

await build({
  root: repo,
  configFile: false,
  mode: "production",
  base,
  envDir: false,
  plugins: [react(), sitePlugin],
  define: { __STATIC_DATA__: "true" },
  logLevel: "warn",
  build: { outDir, emptyOutDir: true, sourcemap: false },
});

// 3. What came out.
function listFiles(dir, prefix = "") {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? listFiles(path.join(dir, entry.name), `${prefix}${entry.name}/`) : [{ name: `${prefix}${entry.name}`, size: statSync(path.join(dir, entry.name)).size }],
  );
}
const files = listFiles(outDir);
const allowed = [/^index\.html$/, /^assets\/[^/]+\.(js|css|png|svg|webp|jpg)$/, /^api\/(source|games)\.json$/, /^(LICENSE|THIRD-PARTY-NOTICES\.txt|RIOT-NOTICE\.txt)$/];
const unexpected = files.filter((file) => !allowed.some((pattern) => pattern.test(file.name)));
if (unexpected.length > 0) fail(`Unexpected files in the output: ${unexpected.map((file) => file.name).join(", ")}`);
for (const required of ["index.html", "api/source.json", "api/games.json", "LICENSE", "THIRD-PARTY-NOTICES.txt", "RIOT-NOTICE.txt"]) {
  if (!files.some((file) => file.name === required)) fail(`The output has no ${required}.`);
}
const sourceJson = JSON.parse(readFileSync(path.join(outDir, "api", "source.json"), "utf8"));
if (sourceJson.kind !== "local" || sourceJson.games !== loaded.games.length) fail("api/source.json does not describe the games that were loaded.");
const script = files.find((file) => /^assets\/.+\.js$/.test(file.name));
if (!script || !readFileSync(path.join(outDir, script.name), "utf8").includes("api/")) fail("The app in the output does not read its data from api/*.json.");
const riot = readFileSync(path.join(outDir, "RIOT-NOTICE.txt"), "utf8");
if (/virtual/i.test(riot) || !riot.includes("GRID esports data") || !riot.includes("not published")) fail("RIOT-NOTICE.txt does not describe real data.");

const total = files.reduce((sum, file) => sum + file.size, 0);
const largest = [...files].sort((a, b) => b.size - a.size).slice(0, 3);
console.log(`[build:site] wrote ${files.length} files, ${total} bytes, to ${outDir}`);
console.log(`[build:site] largest: ${largest.map((file) => `${file.name} (${file.size} B)`).join(", ")}`);
const shown = path.relative(repo, outDir);
console.log(`[build:site] base path ${base}; preview it with: npm run serve:site -- ${shown === "" || shown.startsWith("..") || path.isAbsolute(shown) ? outDir : shown} --base ${base}`);
