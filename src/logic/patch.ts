import type { GameRecord } from "../model/game-record.ts";

export interface PatchRange {
  from: string;
  to: string;
}

function parts(patch: string): [number, number] {
  const [major = "0", minor = "0"] = patch.split(".");
  return [Number(major), Number(minor)];
}

/** Orders "26.9" before "26.10"; strings compare badly, so compare the two numbers. */
export function comparePatch(a: string, b: string): number {
  const [aMajor, aMinor] = parts(a);
  const [bMajor, bMinor] = parts(b);
  return aMajor - bMajor || aMinor - bMinor;
}

export function inPatchRange(patch: string, range: PatchRange): boolean {
  return comparePatch(patch, range.from) >= 0 && comparePatch(patch, range.to) <= 0;
}

/** Patches present in the data, oldest first. */
export function listPatches(games: readonly GameRecord[]): string[] {
  return [...new Set(games.map((game) => game.patch))].sort(comparePatch);
}

/** The season of a patch: its major number (15.x is one season, 16.x the next). */
export function seasonOf(patch: string): number {
  return parts(patch)[0];
}

/** Every patch of the newest season in the data: the screen starts on "this season so far". */
export function defaultPatchRange(patches: readonly string[]): PatchRange {
  if (patches.length === 0) return { from: "0.0", to: "0.0" };
  const sorted = [...patches].sort(comparePatch);
  const newest = sorted[sorted.length - 1]!;
  const first = sorted.find((patch) => seasonOf(patch) === seasonOf(newest)) ?? newest;
  return { from: first, to: newest };
}

/** Keeps the range ordered after the coach moves one end past the other. */
export function normalizeRange(range: PatchRange, moved: "from" | "to"): PatchRange {
  if (comparePatch(range.from, range.to) <= 0) return range;
  return moved === "from" ? { from: range.from, to: range.from } : { from: range.to, to: range.to };
}
