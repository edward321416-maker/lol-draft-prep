// Checks the champion catalog and the portraits against Riot's Data Dragon champion lists of the same version.
//
//   npm run champions:verify -- <folder with en_US-champion.json and ko_KR-champion.json> [--table]
//
// The folder is read, never copied: the app keeps only id, key and the two names of the champions it uses (src/champions/catalog.ts),
// and this script says whether those still agree with the lists, whether every champion has a valid and distinct portrait,
// and that none of the source JSON got into the source tree. One PASS or FAIL line per check; exit code 1 on any FAIL.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const folder = process.argv.slice(2).find((argument) => !argument.startsWith("--"));
const table = process.argv.includes("--table");
if (!folder) {
  console.error("Usage: npm run champions:verify -- <folder with en_US-champion.json and ko_KR-champion.json> [--table]");
  process.exit(1);
}

const { CHAMPIONS, DDRAGON_VERSION, findChampion, matchesQuery } = await import(pathToUrl("src/champions/catalog.ts"));
const { fixtureGames } = await import(pathToUrl("src/data/fixtures/games.ts"));
function pathToUrl(relative) {
  return new URL(`file:///${path.join(repo, relative).replaceAll("\\", "/")}`).href;
}

const results = [];
const check = (name, ok, detail = "") => results.push({ name, ok, detail });
const read = (file) => JSON.parse(readFileSync(path.join(folder, file), "utf8"));

const en = read("en_US-champion.json");
const ko = read("ko_KR-champion.json");
check(`both lists are Data Dragon ${DDRAGON_VERSION} champion lists`, en.version === DDRAGON_VERSION && ko.version === DDRAGON_VERSION && en.type === "champion" && ko.type === "champion", `${en.version} / ${ko.version}`);
const enIds = Object.keys(en.data).sort();
const koIds = Object.keys(ko.data).sort();
check("both languages list the same champions with the same keys", JSON.stringify(enIds) === JSON.stringify(koIds) && enIds.every((id) => en.data[id].key === ko.data[id].key));

check("the practice catalog contains the complete roster", JSON.stringify(enIds) === JSON.stringify(CHAMPIONS.map(entry => entry.id).sort()));

// The catalog against the lists.
const wrong = [];
for (const entry of CHAMPIONS) {
  const english = en.data[entry.id];
  const korean = ko.data[entry.id];
  if (!english || !korean) {
    wrong.push(`${entry.id}: not in the lists`);
    continue;
  }
  if (english.name !== entry.en) wrong.push(`${entry.id}: English "${entry.en}" but the list says "${english.name}"`);
  if (korean.name !== entry.ko) wrong.push(`${entry.id}: Korean "${entry.ko}" but the list says "${korean.name}"`);
  if (Number(english.key) !== entry.key) wrong.push(`${entry.id}: key ${entry.key} but the list says ${english.key}`);
  if (english.image.full !== `${entry.id}.png`) wrong.push(`${entry.id}: image ${english.image.full}`);
}
check(`all ${CHAMPIONS.length} catalog entries agree with the lists (id, key, English name, Korean name, image file)`, wrong.length === 0, wrong.join(" | "));

// Confusion: two champions that share an id, key or name, in the catalog or anywhere in the lists.
const dup = (values) => values.filter((value, index) => values.indexOf(value) !== index);
check("no id, key, English or Korean name is used twice in the catalog", [CHAMPIONS.map((c) => c.id), CHAMPIONS.map((c) => c.key), CHAMPIONS.map((c) => c.en), CHAMPIONS.map((c) => c.ko)].every((list) => dup(list).length === 0));
const sharedKo = dup(Object.values(ko.data).map((c) => c.name));
const sharedEn = dup(Object.values(en.data).map((c) => c.name));
check("no Korean or English name is shared by two champions anywhere in the lists", sharedKo.length === 0 && sharedEn.length === 0, [...sharedKo, ...sharedEn].join(", "));
const lost = [];
for (const entry of CHAMPIONS) {
  for (const probe of [entry.en, entry.id, entry.en.toLowerCase().replace(/[^a-z0-9]/g, ""), entry.key, String(entry.key)]) {
    if (findChampion(probe)?.id !== entry.id) lost.push(`${entry.id} <- ${JSON.stringify(probe)}`);
  }
  const found = CHAMPIONS.filter((other) => matchesQuery(other.en, entry.ko) || matchesQuery(other.ko, entry.ko));
  if (!found.some((other) => other.id === entry.id)) lost.push(`${entry.id}: its own Korean name does not find it`);
}
check("every champion is found again by its name, id, a spelling without punctuation, and its key", lost.length === 0, lost.join(" | "));

// Portraits.
const dir = path.join(repo, "src/assets/ddragon", DDRAGON_VERSION, "champion");
const files = readdirSync(dir).filter((file) => file.endsWith(".png"));
const ids = new Set(CHAMPIONS.map((c) => c.id));
check("every catalog champion has a portrait file named after its Data Dragon id", CHAMPIONS.every((c) => files.includes(`${c.id}.png`)), CHAMPIONS.filter((c) => !files.includes(`${c.id}.png`)).map((c) => c.id).join(", "));
check("there is no portrait file without a catalog entry", files.every((file) => ids.has(file.replace(/\.png$/, ""))), files.filter((file) => !ids.has(file.replace(/\.png$/, ""))).join(", "));
const png = new Map();
const badImages = [];
for (const file of files) {
  const bytes = readFileSync(path.join(dir, file));
  const isPng = bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  if (!isPng || width !== 128 || height !== 128) badImages.push(`${file}: ${isPng ? "" : "not a PNG, "}${width}x${height}`);
  png.set(file, createHash("sha256").update(bytes).digest("hex"));
}
check("every portrait is a valid PNG of 128x128", badImages.length === 0, badImages.join(" | "));
check("no two champions share the same portrait image", dup([...png.values()]).length === 0, dup([...png.values()]).join(", "));

// The extra portraits of this version, when the folder has them, are the very files in the project.
const extra = readdirSync(folder).filter((file) => file.endsWith(".png"));
const different = extra.filter((file) => !existsSync(path.join(dir, file)) || createHash("sha256").update(readFileSync(path.join(folder, file))).digest("hex") !== png.get(file));
check(`the ${extra.length} portraits supplied with the lists are in the project, byte for byte`, extra.length > 0 && different.length === 0, different.join(", "));

// What the virtual games need.
const played = new Set(fixtureGames.flatMap((game) => ["blue", "red"].flatMap((side) => Object.values(game.teams[side].champions))));
const unknown = [...played].filter((name) => !findChampion(name));
const imageless = [...played].filter((name) => findChampion(name) && !files.includes(`${findChampion(name).id}.png`));
check(`all ${played.size} champions of the virtual games are in the catalog and have a portrait`, unknown.length === 0 && imageless.length === 0, [...unknown, ...imageless].join(", "));

// The source lists stay outside the app.
const sourceFiles = [];
const walk = (current) => {
  for (const name of readdirSync(current)) {
    const full = path.join(current, name);
    if (statSync(full).isDirectory()) walk(full);
    else if (/\.(ts|tsx|css|json|mjs)$/.test(name)) sourceFiles.push(full);
  }
};
walk(path.join(repo, "src"));
const shipped = sourceFiles.filter((file) => /standAloneComplex|"blurb"|"partype"|"title"\s*:\s*"the /i.test(readFileSync(file, "utf8")));
check("none of the source JSON (blurbs, titles, stats) is in the source tree", shipped.length === 0, shipped.join(", "));
check("the catalog holds only id, key, English and Korean name per champion", CHAMPIONS.every((entry) => Object.keys(entry).sort().join() === "en,id,key,ko"));

if (table) {
  console.log("id".padEnd(10), "key".padEnd(5), "en".padEnd(10), "ko".padEnd(8), "portrait sha256");
  for (const entry of CHAMPIONS) console.log(entry.id.padEnd(10), String(entry.key).padEnd(5), entry.en.padEnd(10), entry.ko.padEnd(8), png.get(`${entry.id}.png`)?.slice(0, 16));
}
for (const { name, ok, detail } of results) console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok || !detail ? "" : `  <- ${detail}`}`);
const failed = results.filter((result) => !result.ok).length;
console.log(`${results.length - failed} of ${results.length} checks passed (${CHAMPIONS.length} champions, ${files.length} portraits)`);
process.exit(failed === 0 ? 0 : 1);
