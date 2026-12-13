import {
  LANE_POSITIONS,
  SIDES,
  type GameRecord,
  type Lane,
  type LaneSet,
  type Position,
} from "../model/game-record";
import { isCompleteSet, sameSet, setKey } from "./matching";
import { comparePatch, inPatchRange, type PatchRange } from "./patch";

/** Two candidates per lane (slot A and slot B). In the bot lane one position is held fixed. */
export interface LaneCandidates {
  slots: [LaneSet, LaneSet];
  /** Bot lane only: the position that is held while the other one changes. */
  fixed?: Position;
}

/**
 * Candidate swap. Top and mid change their single position. In the bot lane `fixed` stays as it is
 * and the other position takes `champion`. An invalid request (a fixed position that is not in the
 * lane, or none in the bot lane) returns the set unchanged.
 */
export function swapCandidate(
  set: LaneSet,
  lane: Lane,
  fixed: Position | undefined,
  champion: string,
): LaneSet {
  const positions = LANE_POSITIONS[lane];
  if (positions.length === 1) return { ...set, [positions[0]!]: champion };
  const moving = positions.find((position) => position !== fixed);
  if (!fixed || !positions.includes(fixed) || !moving) return set;
  return { ...set, [moving]: champion };
}

/** Changes the held champion of the bot lane in both candidates at once. */
export function setFixedChampion(
  candidates: LaneCandidates,
  champion: string,
): LaneCandidates {
  const { fixed } = candidates;
  if (!fixed) return candidates;
  return {
    ...candidates,
    slots: [
      { ...candidates.slots[0], [fixed]: champion },
      { ...candidates.slots[1], [fixed]: champion },
    ],
  };
}

/**
 * Holds the other bot-lane position. The active candidate keeps both its champions; the other
 * candidate keeps the newly held champion and takes a different one in the position that now moves
 * (`movingPool` lists the champions of that position).
 */
export function holdPosition(
  candidates: LaneCandidates,
  active: 0 | 1,
  fixed: Position,
  movingPool: readonly string[],
): LaneCandidates {
  const moving = LANE_POSITIONS.bot.find((position) => position !== fixed)!;
  const keep = candidates.slots[active];
  const alternative = movingPool.find((champion) => champion !== keep[moving]);
  const other: LaneSet = alternative ? { ...keep, [moving]: alternative } : { ...keep };
  return { slots: active === 0 ? [keep, other] : [other, keep], fixed };
}

/** Champions that appear at a position anywhere in the data, alphabetical. */
export function championPool(games: readonly GameRecord[], position: Position): string[] {
  const names = new Set<string>();
  for (const game of games) {
    for (const side of SIDES) names.add(game.teams[side].champions[position]);
  }
  return [...names].sort((a, b) => a.localeCompare(b));
}

function opponentGames(games: readonly GameRecord[], opponentId: string, range: PatchRange) {
  const found: { game: GameRecord; side: (typeof SIDES)[number] }[] = [];
  for (const game of games) {
    if (game.status !== "finished" || !inPatchRange(game.patch, range)) continue;
    const side = SIDES.find((s) => game.teams[s].id === opponentId);
    if (side) found.push({ game, side });
  }
  return found;
}

function pickLaneSet(lane: Lane, champions: GameRecord["teams"]["blue"]["champions"]): LaneSet {
  const set: LaneSet = {};
  for (const position of LANE_POSITIONS[lane]) set[position] = champions[position];
  return set;
}

/**
 * What the opponent is expected to play in a lane: the lane set they used most often in the range
 * (the most recent patch breaks a tie). Null when the opponent has no finished game in the range.
 */
export function expectedOpponentSet(
  games: readonly GameRecord[],
  opponentId: string,
  lane: Lane,
  range: PatchRange,
): { set: LaneSet; games: number } | null {
  const tally = new Map<string, { set: LaneSet; count: number; latest: string }>();
  for (const { game, side } of opponentGames(games, opponentId, range)) {
    const set = pickLaneSet(lane, game.teams[side].champions);
    const key = setKey(lane, set);
    const entry = tally.get(key) ?? { set, count: 0, latest: game.patch };
    entry.count += 1;
    if (comparePatch(game.patch, entry.latest) > 0) entry.latest = game.patch;
    tally.set(key, entry);
  }
  const ranked = [...tally.entries()].sort(
    ([keyA, a], [keyB, b]) =>
      b.count - a.count || comparePatch(b.latest, a.latest) || keyA.localeCompare(keyB),
  );
  const best = ranked[0]?.[1];
  return best ? { set: best.set, games: best.count } : null;
}

function rank<T>(items: readonly T[], key: (item: T) => string): { item: T; count: number }[] {
  const tally = new Map<string, { item: T; count: number }>();
  for (const item of items) {
    const k = key(item);
    const entry = tally.get(k) ?? { item, count: 0 };
    entry.count += 1;
    tally.set(k, entry);
  }
  return [...tally.entries()]
    .sort(([keyA, a], [keyB, b]) => b.count - a.count || keyA.localeCompare(keyB))
    .map(([, entry]) => entry);
}

/**
 * Starting candidates for a lane: the champions that most often met the opponent's usual pick.
 * In the bot lane the most common ADC is held fixed and the two most common supports next to it
 * become the candidates. Missing slots are filled from the champion pool.
 */
export function suggestCandidates(
  games: readonly GameRecord[],
  opponentId: string,
  lane: Lane,
  theirs: LaneSet | null,
  range: PatchRange,
  pool: Partial<Record<Position, readonly string[]>>,
): LaneCandidates {
  const faced: LaneSet[] = [];
  if (theirs) {
    for (const { game, side } of opponentGames(games, opponentId, range)) {
      if (!sameSet(lane, pickLaneSet(lane, game.teams[side].champions), theirs)) continue;
      const against = side === "blue" ? "red" : "blue";
      faced.push(pickLaneSet(lane, game.teams[against].champions));
    }
  }
  const complete = faced.filter((set) => isCompleteSet(lane, set));
  const ranked = rank(complete, (set) => setKey(lane, set)).map((entry) => entry.item);

  if (lane !== "bot") {
    const position = LANE_POSITIONS[lane][0]!;
    const names = rank(complete, (set) => set[position] ?? "").map((entry) => entry.item[position]!);
    const filler = (pool[position] ?? []).filter((name) => !names.includes(name));
    const [a = "", b = ""] = [...names, ...filler];
    return { slots: [{ [position]: a }, { [position]: b }] };
  }

  const adcPool = pool.adc ?? [];
  const supportPool = pool.support ?? [];
  const first = ranked[0];
  const adc = first?.adc ?? adcPool[0] ?? "";
  const supports = rank(
    complete.filter((set) => set.adc === adc),
    (set) => set.support ?? "",
  ).map((entry) => entry.item.support!);
  const filler = supportPool.filter((name) => !supports.includes(name));
  const [a = "", b = ""] = [...supports, ...filler];
  return {
    slots: [
      { adc, support: a },
      { adc, support: b },
    ],
    fixed: "adc",
  };
}
