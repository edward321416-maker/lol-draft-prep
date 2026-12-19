import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadNotices, standaloneHtmlNoticeComments } from "../scripts/notices.mjs";
import { RIOT_NOTICE } from "./legal";
import { en } from "./i18n/en";
import { ko } from "./i18n/ko";

const read = (filePath: string) => readFileSync(new URL(filePath, import.meta.url), "utf8");
const repoDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

describe("required texts", () => {
  it("keeps the Riot Games notice word for word", () => {
    expect(RIOT_NOTICE).toBe(
      "Cloud9 Draft Prep isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.",
    );
  });

  it("puts the notice in the README and says GRID data is not included", () => {
    const readme = read("../README.md");
    expect(readme).toContain(RIOT_NOTICE);
    expect(readme).toContain("GRID data is not included");
    expect(readme).toContain("DRAFT_PREP_DATA_DIR");
  });

  it("has the MIT license with the agreed holder", () => {
    const license = read("../LICENSE");
    expect(license).toMatch(/^MIT License/);
    expect(license).toContain("Copyright (c) 2026 Cloud9 Draft Prep contributors");
  });

  it("ships separate MIT code/third-party notices and Riot Games rights notice for built artifacts", () => {
    const notices = loadNotices(repoDir);
    expect(notices.projectLicense).toMatch(/^MIT License/);
    expect(notices.projectLicense).toContain("Copyright (c) 2026 Cloud9 Draft Prep contributors");
    expect(notices.thirdPartyNotices).toContain("=== react ");
    expect(notices.thirdPartyNotices).toContain("=== react-dom ");
    expect(notices.thirdPartyNotices).toContain("=== scheduler ");
    expect(notices.thirdPartyNotices).toContain("Meta Platforms, Inc.");
    expect(notices.riotNotice).toContain(RIOT_NOTICE);
    expect(notices.riotNotice).toContain("NOT covered by the MIT license");

    const comments = standaloneHtmlNoticeComments(repoDir);
    const codeIndex = comments.indexOf("CODE LICENSE (MIT) AND THIRD-PARTY RUNTIME CODE NOTICES");
    const riotIndex = comments.indexOf("RIOT GAMES ASSET RIGHTS AND LEGAL NOTICE (SEPARATE FROM CODE MIT LICENSE)");
    expect(codeIndex).toBeGreaterThan(-1);
    expect(riotIndex).toBeGreaterThan(codeIndex);
    expect(comments).not.toMatch(/\bhttps?:\/\//i);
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

  it("pluralizes the English pro-chooser champion count (singular 1, plural 0 and 2+)", () => {
    expect(en.pro.chooser.count(0, 0)).toBe("0 champions · 0 flex");
    expect(en.pro.chooser.count(1, 0)).toBe("1 champion · 0 flex");
    expect(en.pro.chooser.count(1, 1)).toBe("1 champion · 1 flex");
    expect(en.pro.chooser.count(2, 0)).toBe("2 champions · 0 flex");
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
