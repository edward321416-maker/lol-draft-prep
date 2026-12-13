import { describe, expect, it } from "vitest";
import { fixtureGames } from "../data/fixtures/games.ts";
import type { GameRecord, Lane, LaneLeads, LaneSet, LeadPoint, Side } from "../model/game-record.ts";
import { laneLead, leadStat, tCritical95 } from "./laneLead.ts";
import { MIN_SAMPLE_GAMES } from "./sample.ts";
import { lanePressure } from "./pressure.ts";

const point = (gold600: number, gold900 = gold600 * 2): LeadPoint => ({
  at600: { gold: gold600, level: 0 },
  at900: { gold: gold900, level: 0 },
});

const range = { from: "16.1", to: "16.17" };

interface Options {
  patch?: string;
  league?: string;
  blueTop?: string;
  redTop?: string;
  blueAdc?: string;
  redAdc?: string;
  blueSupport?: string;
  redSupport?: string;
  leads?: Partial<LaneLeads>;
  status?: GameRecord["status"];
  assignment?: Partial<GameRecord["laneAssignment"]>;
  blueTeam?: string;
  redTeam?: string;
  events?: GameRecord["earlyEvents"];
  coverage?: number;
}

let counter = 0;
function game(options: Options = {}): GameRecord {
  counter += 1;
  const champions = (top: string, adc: string, support: string) => ({
    top,
    jungle: "Vi",
    mid: "Ahri",
    adc,
    support,
  });
  return {
    schemaVersion: 1,
    gameId: `L-${counter}`,
    source: { provider: "virtual", seriesId: `S-${counter}`, gameId: `S-${counter}-G1` },
    league: options.league ?? "North America",
    patch: options.patch ?? "16.5",
    gameNumber: 1,
    status: options.status ?? "finished",
    teams: {
      blue: {
        id: options.blueTeam ?? "blue-team",
        name: "Blue",
        champions: champions(options.blueTop ?? "Rumble", options.blueAdc ?? "Ezreal", options.blueSupport ?? "Braum"),
      },
      red: {
        id: options.redTeam ?? "red-team",
        name: "Red",
        champions: champions(options.redTop ?? "Gnar", options.redAdc ?? "Lucian", options.redSupport ?? "Nami"),
      },
    },
    laneAssignment: { top: "confirmed", mid: "confirmed", bot: "confirmed", ...options.assignment },
    earlyCoverage: { fromSeconds: 0, toSeconds: options.coverage ?? 600 },
    earlyEvents: options.events ?? [],
    laneLeads: { top: point(100), mid: point(0), botAdc: point(50), botDuo: point(80), ...options.leads },
  };
}

describe("Student t critical values", () => {
  it("matches the table and tends to 1.96", () => {
    expect(tCritical95(1)).toBeCloseTo(12.706, 3);
    expect(tCritical95(15)).toBeCloseTo(2.131, 3);
    expect(tCritical95(30)).toBeCloseTo(2.042, 3);
    expect(tCritical95(60)).toBeCloseTo(2.0, 1);
    expect(tCritical95(120)).toBeCloseTo(1.98, 2);
    expect(tCritical95(5000)).toBeCloseTo(1.96, 2);
  });
});

describe("leadStat", () => {
  it("gives the mean and a 95% interval from the t distribution", () => {
    const stat = leadStat([100, 200, 300])!;
    expect(stat.n).toBe(3);
    expect(stat.mean).toBe(200);
    // sd 100, n 3, t(2) = 4.303: half width 248.4
    expect(stat.low).toBeCloseTo(-48.4, 0);
    expect(stat.high).toBeCloseTo(448.4, 0);
  });

  it("has no interval for one game and nothing for none", () => {
    expect(leadStat([150])).toEqual({ n: 1, mean: 150, low: null, high: null });
    expect(leadStat([])).toBeNull();
  });
});

describe("laneLead", () => {
  const ours = { top: "Rumble" };
  const theirs = { top: "Gnar" };
  const lead = (games: GameRecord[], lane: Lane = "top", o: LaneSet = ours, t: LaneSet = theirs) =>
    laneLead(games, lane, o, t, "North America", range);

  it("turns the blue-minus-red lead to the candidate's side", () => {
    const games = [
      game({ leads: { top: point(300) } }), // Rumble is blue: +300
      game({ blueTop: "Gnar", redTop: "Rumble", leads: { top: point(100) } }), // Rumble is red: -100
    ];
    const result = lead(games)!;
    expect(result.at600?.n).toBe(2);
    expect(result.at600?.mean).toBe(100); // (300 - 100) / 2
    expect(result.champions).toEqual(["Rumble", "Gnar"]);
  });

  it("gives the 15:00 value next to the 10:00 value", () => {
    const result = lead([game({ leads: { top: point(100, 400) } })])!;
    expect(result.at600?.mean).toBe(100);
    expect(result.at900?.mean).toBe(400);
  });

  it("uses the league's games when there are at least five, and says so", () => {
    const games = [
      ...Array.from({ length: MIN_SAMPLE_GAMES }, () => game({ leads: { top: point(100) } })),
      ...Array.from({ length: 4 }, () => game({ league: "LCK", leads: { top: point(900) } })),
    ];
    const result = lead(games)!;
    expect(result.pool).toBe("league");
    expect(result.at600).toMatchObject({ n: 5, mean: 100 });
  });

  it("widens to every league when the league has fewer than five, and says so", () => {
    const games = [
      ...Array.from({ length: 4 }, () => game({ leads: { top: point(100) } })),
      ...Array.from({ length: 3 }, () => game({ league: "LCK", leads: { top: point(300) } })),
    ];
    const result = lead(games)!;
    expect(result.pool).toBe("all");
    expect(result.at600?.n).toBe(7);
    expect(result.at600?.mean).toBeCloseTo((400 + 900) / 7, 5);
  });

  it("compares the ADCs only in the bot lane, whatever the supports", () => {
    const games = [
      game({ blueAdc: "Ezreal", redAdc: "Lucian", blueSupport: "Braum", redSupport: "Nami", leads: { botAdc: point(200) } }),
      game({ blueAdc: "Lucian", redAdc: "Ezreal", blueSupport: "Karma", redSupport: "Lulu", leads: { botAdc: point(100) } }),
    ];
    const result = lead(games, "bot", { adc: "Ezreal", support: "Soraka" }, { adc: "Lucian", support: "Pyke" })!;
    expect(result.at600).toMatchObject({ n: 2, mean: 50 }); // (+200 and -100) / 2
    expect(result.champions).toEqual(["Ezreal", "Lucian"]);
  });

  it("leaves out games with another pair, an unconfirmed lane, no lead, no finish or another patch", () => {
    const games = [
      game({ leads: { top: point(100) } }),
      game({ redTop: "Jax", leads: { top: point(900) } }),
      game({ assignment: { top: "swapped" }, leads: { top: point(900) } }),
      game({ leads: { top: null } }),
      game({ status: "unfinished", leads: { top: point(900) } }),
      game({ patch: "15.9", leads: { top: point(900) } }),
    ];
    const withoutField = { ...game({}), laneLeads: undefined } as GameRecord;
    const result = lead([...games, withoutField])!;
    expect(result.at600).toMatchObject({ n: 1, mean: 100 });
  });

  it("has no numbers when no game has the pair, and nothing without an opponent pick", () => {
    const result = lead([game({ redTop: "Jax" })])!;
    expect(result.at600).toBeNull();
    expect(result.at900).toBeNull();
    expect(laneLead([], "top", ours, null, "North America", range)).toBeNull();
  });
});

describe("laneLead on the virtual games", () => {
  const fixtureRange = { from: "26.18", to: "26.20" };
  const league = "Harbor League";

  it("pools the ADC pair in the league when it has enough games", () => {
    const result = laneLead(fixtureGames, "bot", { adc: "Ezreal", support: "Braum" }, { adc: "Lucian", support: "Nami" }, league, fixtureRange)!;
    expect(result.pool).toBe("league");
    expect(result.at600!.n).toBeGreaterThanOrEqual(MIN_SAMPLE_GAMES);
    // The same ADC pair with another support has the same pool.
    const other = laneLead(fixtureGames, "bot", { adc: "Ezreal", support: "Karma" }, { adc: "Lucian", support: "Nami" }, league, fixtureRange)!;
    expect(other.at600).toEqual(result.at600);
  });

  it("widens a thin pool and keeps its few games", () => {
    const result = laneLead(fixtureGames, "top", { top: "Rumble" }, { top: "Gnar" }, league, fixtureRange)!;
    expect(result.pool).toBe("all");
    expect(result.at600!.n).toBe(2);
    expect(result.at600!.n).toBeLessThan(MIN_SAMPLE_GAMES);
  });
});

describe("lanePressure", () => {
  const FQ = "fq";
  const NA = "North America";
  const combat = (type: "gank" | "kill" | "fight", side: Side, lane: Lane = "top", t = 200) => ({
    t,
    lane,
    zone: "lane" as const,
    type,
    participants: { blue: [], red: [], [side]: ["jungle"] } as GameRecord["earlyEvents"][number]["participants"],
    positions: { status: "none" as const },
  });
  const share = (games: GameRecord[], lane: Lane = "top") => lanePressure(games, FQ, NA, lane, range);

  it("counts a visit, a kill and a fight by the jungler once per game, and games without as judged", () => {
    const games = [
      game({ blueTeam: FQ, events: [combat("gank", "blue")] }),
      game({ redTeam: FQ, events: [combat("kill", "red"), combat("fight", "red", "top", 230)] }),
      game({ blueTeam: FQ, events: [] }),
      game({ blueTeam: FQ, events: [combat("gank", "red")] }), // the other team's jungler
    ];
    expect(share(games).team).toEqual({ involved: 2, judged: 4 });
  });

  it("leaves out games where the lane is not confirmed, the early data stops early, or the game did not finish", () => {
    const games = [
      game({ blueTeam: FQ, events: [combat("gank", "blue")] }),
      game({ blueTeam: FQ, assignment: { top: "swapped" }, events: [combat("gank", "blue")] }),
      game({ blueTeam: FQ, coverage: 180 }),
      game({ blueTeam: FQ, status: "unfinished", events: [combat("gank", "blue")] }),
      game({ blueTeam: FQ, patch: "15.9", events: [combat("gank", "blue")] }),
    ];
    expect(share(games).team).toEqual({ involved: 1, judged: 1 });
  });

  it("ignores a visit after the window, and counts one exactly at its end", () => {
    const at = (t: number) => [game({ blueTeam: FQ, events: [combat("gank", "blue", "top", t)] })];
    expect(share(at(601)).team).toEqual({ involved: 0, judged: 1 });
    expect(share(at(600)).team).toEqual({ involved: 1, judged: 1 });
    expect(lanePressure(at(530), FQ, NA, "top", range, 480).team).toEqual({ involved: 0, judged: 1 });
    expect(lanePressure(at(480), FQ, NA, "top", range, 480).team).toEqual({ involved: 1, judged: 1 });
  });

  it("measures the league over every team of the league, both sides, and not other leagues", () => {
    const games = [
      game({ blueTeam: FQ, events: [combat("gank", "blue")] }),
      game({ blueTeam: "a", redTeam: "b", events: [combat("gank", "red")] }), // one of two sides
      game({ blueTeam: "c", redTeam: "d", events: [] }),
      game({ league: "LCK", blueTeam: "e", redTeam: "f", events: [combat("gank", "blue"), combat("gank", "red")] }),
    ];
    const result = share(games);
    expect(result.team).toEqual({ involved: 1, judged: 1 });
    expect(result.league).toEqual({ involved: 2, judged: 6 });
  });

  it("counts the opponent's games in another league for the opponent but not for the league", () => {
    const games = [game({ league: "LTA Cross-Conference", blueTeam: FQ, events: [combat("gank", "blue")] })];
    const result = share(games);
    expect(result.team).toEqual({ involved: 1, judged: 1 });
    expect(result.league).toEqual({ involved: 0, judged: 0 });
  });

  it("works per lane", () => {
    const games = [game({ blueTeam: FQ, events: [combat("gank", "blue", "bot")] })];
    expect(share(games, "bot").team).toEqual({ involved: 1, judged: 1 });
    expect(share(games, "top").team).toEqual({ involved: 0, judged: 1 });
  });

  it("gives the Hawks' numbers on the virtual games, in both windows", () => {
    const fixtureRange = { from: "26.18", to: "26.20" };
    const ten = lanePressure(fixtureGames, "harbor-hawks", "Harbor League", "bot", fixtureRange);
    // Seven games can be judged for 10 minutes (the game cut off at 3:00 and the one recorded to 8:00 cannot);
    // four have a visit or a fight, one of them after 9:00.
    expect(ten.team).toEqual({ involved: 4, judged: 7 });
    const eight = lanePressure(fixtureGames, "harbor-hawks", "Harbor League", "bot", fixtureRange, 480);
    // For 8 minutes the 8:00 game can be judged as well and the late visit drops out.
    expect(eight.team).toEqual({ involved: 3, judged: 8 });
    expect(ten.league.judged).toBeGreaterThan(ten.team.judged);
  });
});
