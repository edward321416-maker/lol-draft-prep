// Tests written by Junie.
import { expect, it } from "vitest";
import { en } from "./en.ts";
import { ko } from "./ko.ts";

it("keeps forbidden local data folder names out of both fallback messages", () => {
  const forbidden = /lol-derived|app-data|DRAFT_PREP_DATA_DIR|local-data|\/derived\//i;
  expect.soft(en.source.fallback).not.toMatch(forbidden);
  expect.soft(ko.source.fallback).not.toMatch(forbidden);
});
