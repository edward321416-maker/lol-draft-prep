import { describe, expect, it } from "vitest";
import { createInitialState, createReducer, type Action, type AppState } from "../state/app.ts";
import { deriveView } from "../state/view.ts";
import type { Champions, GameRecord, Lane } from "../model/game-record.ts";
import { comparePatch, defaultPatchRange, listPatches } from "./patch.ts";
import { inPositionGap, positionsTrackedFrom } from "./positions.ts";
import { defaultOpponent, groupByLeague, listTeams, opponentChoices } from "./teams.ts";

/**
 * Games shaped like a real provider feed (patch numbers like 15.9 / 16.17, renamed teams, a crossover league,
 * the coach's own team in the data). All of it is invented.
 */
const CHAMPS: Champions = { top: "Aatrox", jungle: "Vi", mid: "Ahri", adc: "Jinx", support: "Lulu" };

function game(
  n: number,
  patch: string,
  league: string,
  blue: [string, string],
  red: [string, string],
  champions: { blue?: Partial<Champions>; red?: Partial<Champions> } = {},
  provider = "grid",
): GameRecord {
  return {
    schemaVersion: 1,
    gameId: `T-${n}`,
    source: { provider, seriesId: `S-${n}`, gameId: `S-${n}-G1` },
    league,
    patch,
    gameNumber: 1,
    status: "finished",
    teams: {
      blue: { id: blue[0], name: blue[1], champions: { ...CHAMPS, ...champions.blue } },
      red: { id: red[0], name: red[1], champions: { ...CHAMPS, jungle: "Sejuani", ...champions.red } },
    },
    laneAssignment: { top: "confirmed", mid: "confirmed", bot: "confirmed" },
    earlyCoverage: { fromSeconds: 0, toSeconds: 480 },
    earlyEvents: [],
  };
}

const C9: [string, string] = ["90001", "Cloud9 Demo"];
const FQ: [string, string] = ["fq", "Harbor Hawks"];
const TL1: [string, string] = ["tl", "Northwind Labs"];
const TL2: [string, string] = ["tl", "Northwind"];
const TL3: [string, string] = ["tl", "Northwind Apex"];
const KC: [string, string] = ["kc", "Delta Drift"];
const NA = "North America";

describe("patch numbers from a provider feed", () => {
  it("orders 15.9 before 15.10 and the 15.x season before 16.x", () => {
    const patches = ["16.2", "15.10", "15.9", "16.17", "15.1", "16.10", "16.9"];
    expect([...patches].sort(comparePatch)).toEqual(["15.1", "15.9", "15.10", "16.2", "16.9", "16.10", "16.17"]);
  });

  it("lists patches present in the data in that order and defaults to the whole newest season", () => {
    const games = ["16.17", "15.10", "15.9", "16.16", "16.2", "15.10", "16.1"].map((patch, i) => game(i, patch, NA, FQ, KC));
    expect(listPatches(games)).toEqual(["15.9", "15.10", "16.1", "16.2", "16.16", "16.17"]);
    expect(defaultPatchRange(listPatches(games))).toEqual({ from: "16.1", to: "16.17" });
  });
});

describe("teams in a real feed", () => {
  const games = [
    game(1, "15.2", NA, TL1, FQ),
    game(2, "16.17", NA, FQ, TL3),
    game(3, "15.12", NA, TL2, C9),
    game(4, "16.3", "LTA Cross-Conference", TL3, KC),
    game(5, "16.4", NA, C9, FQ),
  ];

  it("uses the newest name of a renamed team, whatever the order of the games", () => {
    for (const ordered of [games, [...games].reverse()]) {
      const liquid = listTeams(ordered).find((team) => team.id === "tl");
      expect(liquid?.name).toBe("Northwind Apex");
    }
  });

  it("takes a team's league from the league it played most games in", () => {
    expect(listTeams(games).find((team) => team.id === "tl")?.league).toBe(NA);
  });

  it("keeps the coach's own team out of the opponent list and out of the default", () => {
    const teams = listTeams(games);
    expect(teams.find((team) => team.id === "90001")?.own).toBe(true);
    expect(opponentChoices(teams).map((team) => team.name)).toEqual([
      "Delta Drift",
      "Harbor Hawks",
      "Northwind Apex",
    ]);
    // Delta Drift has the most games here, but the default is the team the own team met most often.
    const more = [
      ...games,
      game(9, "16.6", NA, FQ, C9),
      ...[6, 7, 8].map((n) => game(n, "16.5", "LEC", KC, ["g2", "Lantern Club"])),
    ];
    expect(defaultOpponent(listTeams(more), more)?.id).toBe("fq");
  });

  it("falls back to the team with the most games when the own team is not in the data", () => {
    const other = games.filter((g) => g.teams.blue.id !== "90001" && g.teams.red.id !== "90001");
    expect(defaultOpponent(listTeams(other), other)?.id).toBe("tl");
  });

  it("groups the picker by league with the own league first", () => {
    const teams = opponentChoices(listTeams(games));
    const lec = [...teams, { id: "g2", name: "Lantern Club", league: "LEC", games: 1, own: false }];
    expect(groupByLeague(lec, NA).map((group) => group.league)).toEqual([NA, "LEC", "LTA Cross-Conference"]);
    expect(groupByLeague(lec, undefined).map((group) => group.league)).toEqual(["LEC", "LTA Cross-Conference", NA]);
  });
});

describe("where positions are tracked", () => {
  const grid = game(1, "16.1", NA, FQ, KC);

  it("assumes the provider default when the record does not say", () => {
    expect(positionsTrackedFrom(grid)).toBe(120);
    expect(inPositionGap(grid, 119)).toBe(true);
    expect(inPositionGap(grid, 120)).toBe(false);
    expect(positionsTrackedFrom(game(2, "16.1", NA, FQ, KC, {}, "virtual"))).toBe(0);
  });

  it("prefers what the record says", () => {
    const explicit = { ...grid, earlyCoverage: { ...grid.earlyCoverage, positionsFromSeconds: 30 } };
    expect(positionsTrackedFrom(explicit)).toBe(30);
    expect(inPositionGap(explicit, 45)).toBe(false);
  });
});

describe("starting candidates follow the patch range until the coach edits them", () => {
  // The opponent plays the same lanes in every game; the other side uses different tops in two patch groups.
  const games: GameRecord[] = [
    ...[1, 2, 3].map((n) => game(n, "15.5", NA, FQ, KC, { red: { top: "Camille" } })),
    ...[4, 5, 6].map((n) => game(n, "16.5", NA, FQ, KC, { red: { top: "Jax" } })),
  ];
  const reduce = createReducer(games);
  const run = (state: AppState, ...actions: Action[]) => actions.reduce(reduce, state);
  const topOf = (state: AppState, lane: Lane = "top") => state.lanes[lane].slots[0].top;
  const only = (patch: string): Action[] => [
    { type: "setRange", moved: "from", patch },
    { type: "setRange", moved: "to", patch },
  ];

  it("re-suggests an untouched lane when the range changes", () => {
    const first = run(createInitialState(games), { type: "setOpponent", opponentId: "fq" }, ...only("16.5"));
    expect(topOf(first)).toBe("Jax");
    const second = run(first, ...only("15.5"));
    expect(topOf(second)).toBe("Camille");
  });

  it("keeps a lane the coach has edited", () => {
    const edited = run(
      createInitialState(games),
      { type: "setOpponent", opponentId: "fq" },
      { type: "selectLane", lane: "top" },
      { type: "setCandidate", slot: 0, champion: "Gnar" },
      ...only("15.5"),
    );
    expect(topOf(edited)).toBe("Gnar");
    expect(edited.lanes.top.suggested).toBe(false);
    // The other lanes were untouched and follow the range.
    expect(edited.lanes.mid.suggested).toBe(true);
  });

  it("a new opponent starts every lane from suggestions again", () => {
    const edited = run(
      createInitialState(games),
      { type: "setCandidate", slot: 0, champion: "Gnar" },
      { type: "setOpponent", opponentId: "fq" },
    );
    expect(edited.lanes.bot.suggested).toBe(true);
  });
});

describe("scale", () => {
  it("derives the whole screen quickly for about 1,700 games and 44 teams", () => {
    let seed = 7;
    const next = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };
    const pick = (prefix: string, n: number) => `${prefix}${next(n)}`;
    const patches = ["15.1", "15.9", "15.10", "15.17", "16.1", "16.9", "16.10", "16.17"];
    const games = Array.from({ length: 1700 }, (_, i) => {
      const blue = next(44);
      let red = next(44);
      if (red === blue) red = (red + 1) % 44;
      const champs = () => ({
        top: pick("T", 40),
        mid: pick("M", 40),
        adc: pick("A", 30),
        support: pick("S", 30),
        jungle: pick("J", 30),
      });
      const g = game(
        i,
        patches[next(patches.length)]!,
        next(5) === 0 ? "LCK" : NA,
        [`t${blue}`, `Team ${blue}`],
        [`t${red}`, `Team ${red}`],
        { blue: champs(), red: champs() },
      );
      g.earlyEvents =
        next(3) === 0
          ? [
              {
                t: 200,
                lane: "top",
                zone: "lane",
                type: "kill",
                participants: { blue: ["top", "jungle"], red: ["top"] },
                positions: { status: "none" },
              },
            ]
          : [];
      return g;
    });
    const reduce = createReducer(games);
    const started = performance.now();
    let state = createInitialState(games);
    state = reduce(state, { type: "setOpponent", opponentId: "t3" });
    state = reduce(state, { type: "setRange", moved: "from", patch: "15.1" });
    deriveView(games, state);
    const elapsed = performance.now() - started;
    // Generous bound: it only guards against something quadratic sneaking in.
    expect(elapsed).toBeLessThan(1500);
  });
});
