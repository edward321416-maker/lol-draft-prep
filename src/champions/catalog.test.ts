import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { fixtureGames } from "../data/fixtures/games.ts";
import { POSITIONS } from "../model/game-record.ts";
import { CHAMPIONS, championName, findChampion, matchesQuery } from "./catalog.ts";
import { portraitUrl } from "./portraits.ts";

const portraitDir = path.resolve(import.meta.dirname, "../assets/ddragon/16.20.1/champion");
const portraitIds = readdirSync(portraitDir).map((file) => file.replace(/\.png$/, ""));
const used = [
  ...new Set(
    fixtureGames.flatMap((game) => (["blue", "red"] as const).flatMap((side) => POSITIONS.map((p) => game.teams[side].champions[p]))),
  ),
];

describe("champion catalog", () => {
  it("knows every champion of the virtual games, in both languages", () => {
    const unknown = used.filter((name) => !findChampion(name));
    expect(unknown).toEqual([]);
    for (const name of used) {
      expect(championName("ko", name)).not.toBe("");
      expect(championName("en", name)).toBe(name);
    }
  });

  it("finds a champion by display name, Data Dragon id, or a spelling without spaces and punctuation", () => {
    expect(findChampion("Kai'Sa")?.id).toBe("Kaisa");
    expect(findChampion("Kaisa")?.en).toBe("Kai'Sa");
    expect(findChampion("lee sin")?.id).toBe("LeeSin");
    expect(findChampion("LeeSin")?.ko).toBe("리 신");
    expect(findChampion("Nobody")).toBeUndefined();
  });

  it("shows the Korean name only for a listed champion, and the record's own name otherwise", () => {
    expect(championName("ko", "Lulu")).toBe("룰루");
    expect(championName("en", "Lulu")).toBe("Lulu");
    expect(championName("ko", "Unlisted One")).toBe("Unlisted One");
  });

  it("searches in English and Korean, ignoring case, spaces and punctuation", () => {
    expect(matchesQuery("Kai'Sa", "kai")).toBe(true);
    expect(matchesQuery("Kai'Sa", "카이")).toBe(true);
    expect(matchesQuery("Lee Sin", "leesin")).toBe(true);
    expect(matchesQuery("Lee Sin", "리신")).toBe(true);
    expect(matchesQuery("Lulu", "nami")).toBe(false);
    expect(matchesQuery("Lulu", "")).toBe(true);
  });

  it("has no two entries with the same name or id", () => {
    expect(new Set(CHAMPIONS.map((entry) => entry.id)).size).toBe(CHAMPIONS.length);
    expect(new Set(CHAMPIONS.map((entry) => entry.en)).size).toBe(CHAMPIONS.length);
    expect(new Set(CHAMPIONS.map((entry) => entry.ko)).size).toBe(CHAMPIONS.length);
  });

  it("has a catalog entry for every portrait file", () => {
    const entries = new Set(CHAMPIONS.map((entry) => entry.id));
    expect(portraitIds.filter((id) => !entries.has(id))).toEqual([]);
  });

  it("has a portrait for every champion of the virtual games and for every catalog entry", () => {
    expect(used.filter((name) => !portraitIds.includes(findChampion(name)!.id))).toEqual([]);
    expect(CHAMPIONS.filter((entry) => !portraitIds.includes(entry.id)).map((entry) => entry.id)).toEqual([]);
    for (const entry of CHAMPIONS) expect(portraitUrl(entry.en), entry.id).toBeTruthy();
  });

  it("gives no portrait to a champion that is not in the catalog, so the text-and-role fallback applies to it", () => {
    expect(portraitUrl("Unlisted One")).toBeUndefined();
    expect(findChampion("Unlisted One")).toBeUndefined();
  });

  it("finds a champion by Riot's numeric key, as a number or as the digits a record may carry", () => {
    expect(findChampion(266)?.id).toBe("Aatrox");
    expect(findChampion("145")?.en).toBe("Kai'Sa");
    expect(findChampion("64")?.id).toBe("LeeSin");
    expect(findChampion(999999)).toBeUndefined();
    expect(findChampion("0")).toBeUndefined();
  });

  it("has a distinct numeric key for every champion", () => {
    expect(new Set(CHAMPIONS.map((entry) => entry.key)).size).toBe(CHAMPIONS.length);
    expect(CHAMPIONS.every((entry) => Number.isInteger(entry.key) && entry.key > 0)).toBe(true);
  });
});
