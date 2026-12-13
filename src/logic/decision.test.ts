import { describe, expect, it } from "vitest";
import { fixtureGames } from "../data/fixtures/games.ts";
import { analyzeLane } from "./analysis.ts";
import { leadEdge } from "./decision.ts";
import { leadStat, type LaneLeadResult } from "./laneLead.ts";

function lead(values: number[], champions: [string, string] = ["Ahri", "Taliyah"]): LaneLeadResult {
  return { pool: "league", league: "Harbor League", at600: leadStat(values), at900: leadStat(values), champions };
}

const many = (centre: number, spread = 30) => Array.from({ length: 10 }, (_, i) => centre + (i - 5) * spread);

describe("leadEdge", () => {
  it("is clear when both leads have enough games and the intervals do not overlap", () => {
    const edge = leadEdge(lead(many(300), ["Ahri", "Taliyah"]), lead(many(-200), ["Orianna", "Taliyah"]));
    expect(edge).toEqual({ leader: 0, kind: "clear" });
    expect(leadEdge(lead(many(-200), ["Orianna", "Taliyah"]), lead(many(300), ["Ahri", "Taliyah"]))).toEqual({
      leader: 1,
      kind: "clear",
    });
  });

  it("is only slight when the intervals overlap", () => {
    const edge = leadEdge(lead(many(60, 200), ["Ahri", "Taliyah"]), lead(many(0, 200), ["Orianna", "Taliyah"]));
    expect(edge).toEqual({ leader: 0, kind: "slight" });
  });

  it("claims nothing when one lead stands on fewer than five games", () => {
    const edge = leadEdge(lead(many(300), ["Ahri", "Taliyah"]), lead([-200, -250, -300], ["Orianna", "Taliyah"]));
    expect(edge).toEqual({ leader: null, kind: "none", reason: "few" });
  });

  it("claims nothing when both candidates are the same pair (the bot lane compares the ADCs only)", () => {
    const same = lead(many(100), ["Ezreal", "Lucian"]);
    expect(leadEdge(same, lead(many(100), ["Ezreal", "Lucian"]))).toEqual({ leader: null, kind: "none", reason: "same" });
  });

  it("claims nothing when a lead is missing", () => {
    expect(leadEdge(null, lead(many(0)))).toEqual({ leader: null, kind: "none", reason: "missing" });
    const empty: LaneLeadResult = { ...lead(many(0)), at600: null };
    expect(leadEdge(empty, lead(many(0), ["Orianna", "Taliyah"]))).toEqual({
      leader: null,
      kind: "none",
      reason: "missing",
    });
  });

  it("claims nothing when the two leads come from different game sets (one league, every league)", () => {
    const league = lead(many(300), ["Ahri", "Taliyah"]);
    const everyLeague: LaneLeadResult = { ...lead(many(-200), ["Orianna", "Taliyah"]), pool: "all" };
    expect(leadEdge(league, everyLeague)).toEqual({ leader: null, kind: "none", reason: "population" });
    expect(leadEdge(everyLeague, league)).toEqual({ leader: null, kind: "none", reason: "population" });
  });

  it("still compares two leads that both come from every league", () => {
    const first: LaneLeadResult = { ...lead(many(300), ["Ahri", "Taliyah"]), pool: "all" };
    const second: LaneLeadResult = { ...lead(many(-200), ["Orianna", "Taliyah"]), pool: "all" };
    expect(leadEdge(first, second)).toEqual({ leader: 0, kind: "clear" });
  });

  it("says nothing when two different pairs have exactly the same mean", () => {
    const edge = leadEdge(lead(many(50), ["Ahri", "Taliyah"]), lead(many(50), ["Orianna", "Taliyah"]));
    expect(edge).toEqual({ leader: null, kind: "none", reason: "level" });
  });
});

describe("leadEdge on the virtual games", () => {
  const range = { from: "26.18", to: "26.20" };
  const hawks = { id: "harbor-hawks", league: "Harbor League" };

  it("has no edge in the top lane (few games) or in the bot lane (same ADC)", () => {
    const top = (champion: string) => analyzeLane(fixtureGames, hawks, "top", { top: champion }, range).lead;
    expect(leadEdge(top("Renekton"), top("Rumble")).reason).toBe("few");
    const bot = (support: string) =>
      analyzeLane(fixtureGames, hawks, "bot", { adc: "Ezreal", support }, range).lead;
    expect(leadEdge(bot("Braum"), bot("Karma")).reason).toBe("same");
  });
});
