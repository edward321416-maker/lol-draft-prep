// Prints how the lane numbers look for some opponents on the records in DRAFT_PREP_DATA_DIR,
// using the same code the screen uses (default candidates included): the exact-matchup counts,
// the opponent's jungle pressure per lane and the candidates' gold lead. Prints numbers only.
//
//   DRAFT_PREP_DATA_DIR=<folder> npm run local:report -- [--season 16] [--from 16.1 --to 16.17] [--opponents "FlyQuest,LYON"]
//
// --window 8|10 sets the jungler window in minutes (default 10). --season N takes every patch that starts with "N." in the data. Without --from/--to/--season the
// app's default patch range (every patch of the newest season) is used.
import { loadLocalGames } from "../server/localData.ts";
import { analyzeLane } from "../src/logic/analysis.ts";
import { MIN_LEAD_GAMES, type LaneLeadResult, type LeadStat } from "../src/logic/laneLead.ts";
import { listPatches } from "../src/logic/patch.ts";
import { lanePressure, shareOf } from "../src/logic/pressure.ts";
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
const windowOption = option("window");
if (windowOption) state = reduce(state, { type: "setWindow", window: Number(windowOption) === 8 ? 480 : 600 });
const range = state.range;
const windowSeconds = state.window;

const teams = listTeams(games);
const wanted = (option("opponents") ?? "FlyQuest,LYON,Team Liquid Alienware,Shopify Rebellion,Disguised")
  .split(",")
  .map((name) => name.trim().toLowerCase());

const label = (lane: Lane, set: LaneSet | null) =>
  set ? Object.values(lane === "bot" ? [set.adc, set.support] : [set[lane === "top" ? "top" : "mid"]]).join(" + ") : "-";

console.log(`Records: ${games.length} (${loaded.skipped} skipped), ${teams.length} teams, ${patches.length} patches`);
console.log(`Patch range: ${range.from} to ${range.to}; jungler window: first ${windowSeconds / 60} min`);
console.log("");
console.log("| Opponent | Lane | Usual pick | Candidate A | A: matched / judgeable / involved | A: League reference | Candidate B | B: matched / judgeable / involved | B: League reference |");
console.log("| --- | --- | --- | --- | --- | --- | --- | --- | --- |");

const leadText = (lead: LaneLeadResult | null): string => {
  const stat: LeadStat | null | undefined = lead?.at600;
  if (!lead || !stat) return "no games";
  const sign = (value: number) => (Math.round(value) > 0 ? `+${Math.round(value)}` : String(Math.round(value)));
  const interval = stat.low === null || stat.high === null ? "" : ` [${sign(stat.low)}, ${sign(stat.high)}]`;
  const pool = lead.pool === "league" ? lead.league : "all leagues";
  return `${sign(stat.mean)}${interval} n=${stat.n} ${pool}${stat.n < MIN_LEAD_GAMES ? " (few games)" : ""}`;
};
const percent = (value: number | null) => (value === null ? "-" : `${Math.round(value * 100)}%`);
const newNumbers: string[] = [];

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
    const pressure = lanePressure(games, team.id, team.league, lane, range, windowSeconds);
    const leads = laneState.slots.map((slot) => analyzeLane(games, { id: team.id, league: team.league }, lane, slot, range, windowSeconds).lead);
    newNumbers.push(
      `| ${team.name} | ${lane} | ${pressure.team.involved} / ${pressure.team.judged} (${percent(shareOf(pressure.team))}) | ${pressure.league.involved} / ${pressure.league.judged} (${percent(shareOf(pressure.league))}) | ${leadText(leads[0] ?? null)} | ${leadText(leads[1] ?? null)} |`,
    );
    const cells = laneState.slots.map((slot) => {
      const analysis = analyzeLane(games, { id: team.id, league: team.league }, lane, slot, range, windowSeconds);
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
console.log("Jungler pressure over all games of the range (came to the lane or fought there) and the candidates' gold lead at 10:00:");
console.log("");
console.log("| Opponent | Lane | Opponent pressure | League pressure | A: gold lead at 10:00 | B: gold lead at 10:00 |");
console.log("| --- | --- | --- | --- | --- | --- |");
for (const row of newNumbers) console.log(row);
console.log("");
console.log(`${derivations} full screen derivations in ${elapsed.toFixed(0)} ms (${(elapsed / Math.max(derivations, 1)).toFixed(1)} ms each, including the candidate analyses)`);
