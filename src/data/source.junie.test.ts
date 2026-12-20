// Tests written by Junie.
import { describe, expect, it } from "vitest";
import { chooseSource } from "./source.ts";

const answer = (body: unknown) => () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) });

describe("the local source provider", () => {
  it("carries the provider from the endpoint", async () => {
    expect((await chooseSource(answer({ kind: "local", provider: "grid" }))).provider).toBe("grid");
  });

  it("leaves the provider absent when an older endpoint does not include it", async () => {
    expect((await chooseSource(answer({ kind: "local" }))).provider).toBeUndefined();
  });

  it("drops malformed providers from the endpoint", async () => {
    for (const provider of ["", null, 17, {}, []]) {
      const source = await chooseSource(answer({ kind: "local", provider }));
      expect(source.kind).toBe("local");
      expect(source.provider).toBeUndefined();
    }
  });
});
