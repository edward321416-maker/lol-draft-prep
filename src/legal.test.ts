import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadNotices, standaloneHtmlNoticeComments } from "../scripts/notices.mjs";
import { RIOT_LEGAL_JIBBER_JABBER, RIOT_NOTICE } from "./legal";
import { en } from "./i18n/en";
import { ko } from "./i18n/ko";

const read = (filePath: string) => readFileSync(new URL(filePath, import.meta.url), "utf8");
const repoDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

describe("required texts", () => {
  it("keeps the Riot Games notice word for word", () => {
    expect(RIOT_NOTICE).toBe(
      "Cloud9 Draft Prep isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.",
    );
    expect(RIOT_LEGAL_JIBBER_JABBER).toBe(
      "Cloud9 Draft Prep was created under Riot Games' \"Legal Jibber Jabber\" policy using assets owned by Riot Games. Riot Games does not endorse or sponsor this project.",
    );
  });

  it("puts the notice in the README and says GRID data is not included", () => {
    const readme = read("../README.md");
    expect(readme).toContain(RIOT_NOTICE);
    expect(readme).toContain(RIOT_LEGAL_JIBBER_JABBER);
    expect(readme).toContain("GRID data is not included");
    expect(readme).toContain("DRAFT_PREP_DATA_DIR");
  });

  it("has the MIT license with the agreed holder", () => {
    const license = read("../LICENSE");
    expect(license).toMatch(/^MIT License/);
    expect(license).toContain("Copyright (c) 2026 Cloud9 Draft Prep contributors");
  });

  it("ships separate MIT code/third-party notices and Riot Games rights notice for built artifacts", () => {
    const distNotices = loadNotices(repoDir, { includeVitePreload: true });
    expect(distNotices.projectLicense).toMatch(/^MIT License/);
    expect(distNotices.projectLicense).toContain("Copyright (c) 2026 Cloud9 Draft Prep contributors");
    expect(distNotices.thirdPartyNotices).toContain("=== react ");
    expect(distNotices.thirdPartyNotices).toContain("=== react-dom ");
    expect(distNotices.thirdPartyNotices).toContain("=== scheduler ");
    expect(distNotices.thirdPartyNotices).toContain("=== vite ");
    expect(distNotices.thirdPartyNotices).toContain("VoidZero Inc. and Vite contributors");
    expect(distNotices.thirdPartyNotices).toContain("Meta Platforms, Inc.");
    expect(distNotices.riotNotice).toContain(RIOT_NOTICE);
    expect(distNotices.riotNotice).toContain(RIOT_LEGAL_JIBBER_JABBER);
    expect(distNotices.riotNotice).toContain("NOT covered by the MIT license");

    const standaloneNotices = loadNotices(repoDir);
    expect(standaloneNotices.thirdPartyNotices).not.toContain("=== vite ");

    const comments = standaloneHtmlNoticeComments(repoDir);
    const codeIndex = comments.indexOf("CODE LICENSE (MIT) AND THIRD-PARTY RUNTIME CODE NOTICES");
    const riotIndex = comments.indexOf("RIOT GAMES ASSET RIGHTS AND LEGAL NOTICE (SEPARATE FROM CODE MIT LICENSE)");
    expect(codeIndex).toBeGreaterThan(-1);
    expect(riotIndex).toBeGreaterThan(codeIndex);
    expect(comments).toContain(RIOT_NOTICE);
    expect(comments).toContain(RIOT_LEGAL_JIBBER_JABBER);
    expect(comments).not.toContain("=== vite ");
    expect(comments).not.toMatch(/\bhttps?:\/\//i);
  });
});

describe("the Riot notice and where the games come from", () => {
  const coverage = en.footer.coverage({ leagues: ["LCK", "LEC"], teams: 12, patchFrom: "15.1", patchTo: "16.2" });

  it("says the games are virtual for the default build", () => {
    const notice = loadNotices(repoDir, { includeVitePreload: true }).riotNotice;
    expect(notice).toContain("They are shown only to identify champions and the map with virtual games.");
    expect(notice).not.toContain("GRID");
  });

  it("says the games come from GRID, what they cover and that the raw files are not published, for a real-data build", () => {
    const notice = loadNotices(repoDir, { includeVitePreload: true, dataSource: { kind: "grid", coverage } }).riotNotice;
    expect(notice).toContain("They are shown only to identify champions and the map.");
    expect(notice).toContain("The teams, games and positions in this build come from GRID esports data provided to Cloud9 x JetBrains hackathon participants.");
    expect(notice).toContain("Coverage: 2 leagues (LCK, LEC), 12 teams, patches 15.1 to 16.2.");
    expect(notice).toContain("The raw GRID files are not published.");
    expect(notice).not.toMatch(/virtual/i);
    // The Riot sentences stay as they were.
    expect(notice).toContain("NOT covered by the MIT license");
    expect(notice).toContain(RIOT_NOTICE);
    expect(notice).toContain(RIOT_LEGAL_JIBBER_JABBER);
  });

  it("leaves the coverage out when there is none", () => {
    const notice = loadNotices(repoDir, { dataSource: { kind: "grid" } }).riotNotice;
    expect(notice).toContain("hackathon participants. The raw GRID files are not published.");
    expect(notice).not.toContain("Coverage:");
  });
});

describe("locales", () => {
  function shape(value: unknown): unknown {
    if (typeof value === "function") return "function";
    if (typeof value === "string") return "string";
    return Object.fromEntries(Object.entries(value as object).map(([key, inner]) => [key, shape(inner)]));
  }

  it("Korean has exactly the keys of English, function for function", () => {
    expect(shape(ko)).toEqual(shape(en));
  });

  it("pluralizes English count strings cleanly for n = 0, 1, and 2", () => {
    expect(en.pro.chooser.count(0, 0)).toBe("0 champions · 0 flex");
    expect(en.pro.chooser.count(1, 0)).toBe("1 champion · 0 flex");
    expect(en.pro.chooser.count(1, 1)).toBe("1 champion · 1 flex");
    expect(en.pro.chooser.count(2, 0)).toBe("2 champions · 0 flex");

    expect(en.pro.setup.restartAsk(0)).toBe(
      "Changing the draft order changes who acts in every turn, so the 0 turns played are cleared.",
    );
    expect(en.pro.setup.restartAsk(1)).toBe(
      "Changing the draft order changes who acts in every turn, so the 1 turn played is cleared.",
    );
    expect(en.pro.setup.restartAsk(2)).toBe(
      "Changing the draft order changes who acts in every turn, so the 2 turns played are cleared.",
    );

    expect(en.pro.reset.ask(0)).toBe("Clear all 0 turns?");
    expect(en.pro.reset.ask(1)).toBe("Clear 1 turn?");
    expect(en.pro.reset.ask(2)).toBe("Clear all 2 turns?");

    expect(en.pro.now.run("Cloud9", 1, 0)).toBe("Cloud9 picks 0\u00a0times in a row: this is 1\u00a0of\u00a00");
    expect(en.pro.now.run("Cloud9", 1, 1)).toBe("Cloud9 picks 1\u00a0time in a row: this is 1\u00a0of\u00a01");
    expect(en.pro.now.run("Cloud9", 1, 2)).toBe("Cloud9 picks 2\u00a0times in a row: this is 1\u00a0of\u00a02");

    expect(en.focus.zoom.hidden(0)).toBe(
      "0 recorded players are outside the zoomed view; they are listed beside the map.",
    );
    expect(en.focus.zoom.hidden(1)).toBe(
      "1 recorded player is outside the zoomed view; they are listed beside the map.",
    );
    expect(en.focus.zoom.hidden(2)).toBe(
      "2 recorded players are outside the zoomed view; they are listed beside the map.",
    );

    expect(en.board.bansCount(0, 0)).toBe("0\u00a0/\u00a00 bans");
    expect(en.board.bansCount(1, 1)).toBe("1\u00a0/\u00a01 ban");
    expect(en.board.bansCount(1, 2)).toBe("1\u00a0/\u00a02 bans");

    expect(en.board.summaryOwn(0, 0)).toBe("The jungler came in 0 of 0 judgeable games");
    expect(en.board.summaryOwn(1, 1)).toBe("The jungler came in 1 of 1 judgeable game");
    expect(en.board.summaryOwn(1, 2)).toBe("The jungler came in 1 of 2 judgeable games");

    expect(en.laneCard.pressureValue(0, 0)).toBe("0\u00a0/\u00a00 games");
    expect(en.laneCard.pressureValue(1, 1)).toBe("1\u00a0/\u00a01 game");
    expect(en.laneCard.pressureValue(1, 2)).toBe("1\u00a0/\u00a02 games");

    expect(en.candidates.judgeableOfMatched(0, 0)).toBe("0 of 0 matched games judgeable");
    expect(en.candidates.judgeableOfMatched(1, 1)).toBe("1 of 1 matched game judgeable");
    expect(en.candidates.judgeableOfMatched(1, 2)).toBe("1 of 2 matched games judgeable");
  });

  it("no Korean string is empty", () => {
    const empties: string[] = [];
    const walk = (value: unknown, path: string) => {
      if (typeof value === "string" && value.trim() === "") empties.push(path);
      else if (typeof value === "object" && value) {
        for (const [key, inner] of Object.entries(value)) walk(inner, `${path}.${key}`);
      }
    };
    walk(ko, "ko");
    expect(empties).toEqual([]);
  });
});
