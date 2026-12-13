import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { RIOT_NOTICE } from "./legal";
import { en } from "./i18n/en";
import { ko } from "./i18n/ko";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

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
