// Prints how the lane numbers look for some opponents on the records in DRAFT_PREP_DATA_DIR,
// using the same code the screen uses (default candidates included). Prints counts only.
//
//   DRAFT_PREP_DATA_DIR=<folder> npm run local:report -- [--season 16] [--from 16.1 --to 16.17] [--opponents "FlyQuest,LYON"]
//
// --season N takes every patch that starts with "N." in the data. Without --from/--to/--season the
// app's default patch range is used.
import { loadLocalGames } from "../server/localData.ts";
import { analyzeLane } from "../src/logic/analysis.ts";
import { listPatches } from "../src/logic/patch.ts";
import { listTeams } from "../src/logic/teams.ts";
import { createInitialState, createReducer } from "../src/state/app.ts";
import { deriveView } from "../src/state/view.ts";
import { LANES, type Lane, type LaneSet } from "../src/model/game-record.ts";

const dir = process.env.DRAFT_PREP_DATA_DIR?.trim();
if (!dir) {
  console.error("Set DRAFT_PREP_DATA_DIR to the folder with the derived records.");
  process.exit(1);
}

function option(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const loaded = await loadLocalGames(dir);
const games = loaded.games;
const patches = listPatches(games);
const reduce = createReducer(games);

let state = createInitialState(games);
const season = option("season");
const from = option("from") ?? (season ? patches.find((patch) => patch.startsWith(`${season}.`)) : undefined);
const to = option("to") ?? (season ? [...patches].reverse().find((patch) => patch.startsWith(`${season}.`)) : undefined);
if (from) state = reduce(state, { type: "setRange", moved: "from", patch: from });
if (to) state = reduce(state, { type: "setRange", moved: "to", patch: to });
const range = state.range;

const teams = listTeams(games);
const wanted = (option("opponents") ?? "FlyQuest,LYON,Team Liquid Alienware,Shopify Rebellion,Disguised")
  .split(",")
  .map((name) => name.trim().toLowerCase());

const label = (lane: Lane, set: LaneSet | null) =>
  set ? Object.values(lane === "bot" ? [set.adc, set.support] : [set[lane === "top" ? "top" : "mid"]]).join(" + ") : "-";

console.log(`Records: ${games.length} (${loaded.skipped} skipped), ${teams.length} teams, ${patches.length} patches`);
console.log(`Patch range: ${range.from} to ${range.to}`);
console.log("");
console.log("| Opponent | Lane | Usual pick | Candidate A | A: matched / judgeable / involved | A: League reference | Candidate B | B: matched / judgeable / involved | B: League reference |");
console.log("| --- | --- | --- | --- | --- | --- | --- | --- | --- |");

const started = performance.now();
let derivations = 0;
for (const name of wanted) {
  const team = teams.find((candidate) => candidate.name.toLowerCase() === name);
  if (!team) {
    console.log(`| ${name} | not found |`);
    continue;
  }
  const opened = reduce(state, { type: "setOpponent", opponentId: team.id });
  for (const lane of LANES) {
    const laneState = opened.lanes[lane];
    deriveView(games, reduce(opened, { type: "selectLane", lane }));
    derivations += 1;
    const cells = laneState.slots.map((slot) => {
      const analysis = analyzeLane(games, { id: team.id, league: team.league }, lane, slot, range);
      const { matched, judgeable, involved } = analysis.counts;
      const reference =
        analysis.scope === "league" ? `needed: ${analysis.rows.length} games` : analysis.scope === "none" ? "needed: none in league" : "no";
      return { text: label(lane, slot), counts: `${matched} / ${judgeable} / ${involved}`, reference, theirs: analysis.theirs };
    });
    const usual = label(lane, cells[0]?.theirs ?? null);
    console.log(
      `| ${team.name} | ${lane} | ${usual} | ${cells[0]!.text} | ${cells[0]!.counts} | ${cells[0]!.reference} | ${cells[1]!.text} | ${cells[1]!.counts} | ${cells[1]!.reference} |`,
    );
  }
}
const elapsed = performance.now() - started;
console.log("");
console.log(`${derivations} full screen derivations in ${elapsed.toFixed(0)} ms (${(elapsed / Math.max(derivations, 1)).toFixed(1)} ms each, including the candidate analyses)`);
