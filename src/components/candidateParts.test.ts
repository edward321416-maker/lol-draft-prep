import { describe, expect, it } from "vitest";
import { fixtureGames } from "../data/fixtures/games.ts";
import { analyzeLane } from "../logic/analysis.ts";
import { sharesLead } from "./candidateParts.tsx";

const range = { from: "26.18", to: "26.20" };
const hawks = { id: "harbor-hawks", league: "Harbor League" };
const bot = (adc: string, support: string) => analyzeLane(fixtureGames, hawks, "bot", { adc, support }, range);

describe("sharesLead", () => {
  it("is one shared ADC lead when both bot candidates have the same ADC", () => {
    expect(sharesLead("bot", bot("Ezreal", "Braum"), bot("Ezreal", "Karma"))).toBe(true);
  });

  it("is two leads when the ADCs differ (the support is held instead)", () => {
    expect(sharesLead("bot", bot("Ezreal", "Braum"), bot("Jinx", "Braum"))).toBe(false);
  });

  it("is never shared in the top and mid lanes", () => {
    const top = (champion: string) => analyzeLane(fixtureGames, hawks, "top", { top: champion }, range);
    expect(sharesLead("top", top("Renekton"), top("Renekton"))).toBe(false);
  });

  it("is not shared when there is no lead to share", () => {
    const none = analyzeLane(fixtureGames, { id: "nobody", league: "Harbor League" }, "bot", { adc: "Ezreal" }, range);
    expect(sharesLead("bot", none, none)).toBe(false);
  });
});
