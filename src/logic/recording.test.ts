import { describe, expect, it } from "vitest";
import { parseGameTime, fileAt, gameAt } from "./recording.ts";

describe("recording clock", () => {
  it("requires a valid game clock in minutes and seconds", () => {
    expect(parseGameTime(" 3:42 ")).toBe(222);
    expect(parseGameTime("65:00")).toBe(3900);
    for (const invalid of ["", "-1:03", "1:60", "1:2", "1.54", "3:42x"]) expect(parseGameTime(invalid)).toBeNull();
  });

  it("keeps the offset for lead-in, first involvement, scene changes and fractional frame times", () => {
    const anchor = { file: 70, game: 222 };
    expect(fileAt(anchor, 212, 120)).toBe(60);
    expect(fileAt(anchor, 258, 120)).toBe(106);
    expect(gameAt(anchor, 106)).toBe(258);
    expect(fileAt({ ...anchor, file: 70.25 }, 222, 120)).toBe(70.25);
    expect(fileAt({ file: 0, game: 222 }, 212, 120)).toBeNull();
    expect(fileAt(anchor, 272, 120)).toBeNull();
    expect(fileAt(anchor, 152, 120)).toBe(0);
    expect(fileAt(anchor, 222, Infinity)).toBeNull();
    expect(fileAt({ file: 20, game: 4 }, -6, 120)).toBeNull();
    expect(gameAt({ file: 60, game: 20 }, 30)).toBeNull();
  });
});

