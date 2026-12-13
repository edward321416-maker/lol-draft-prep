import {
  LANE_POSITIONS,
  SIDES,
  type GameRecord,
  type Lane,
  type LaneSet,
  type Position,
} from "../model/game-record.ts";
import { isCompleteSet, sameSet, setKey } from "./matching.ts";
import { comparePatch, inPatchRange, type PatchRange } from "./patch.ts";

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

/**
 * Champions at a position ordered by how often anyone played them in the range, then the rest of the pool
 * alphabetically. Used to fill a candidate slot when the opponent's history has too few champions.
 */
export function popularChampions(
  games: readonly GameRecord[],
  position: Position,
  range: PatchRange,
  pool: readonly string[],
): string[] {
  const counts = new Map<string, number>();
  for (const game of games) {
    if (game.status !== "finished" || !inPatchRange(game.patch, range)) continue;
    for (const side of SIDES) {
      const name = game.teams[side].champions[position];
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }
  const ranked = [...counts.entries()]
    .sort(([nameA, a], [nameB, b]) => b - a || nameA.localeCompare(nameB))
    .map(([name]) => name);
  return [...ranked, ...pool.filter((name) => !counts.has(name))];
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

/**
 * The champion the opponent played most often at one position in the range (ties: alphabetical), or null when it has no
 * finished game there. Used for the jungle, which the lane comparison has no usual pick for.
 */
export function usualChampion(
  games: readonly GameRecord[],
  opponentId: string,
  position: Position,
  range: PatchRange,
): string | null {
  const counts = new Map<string, number>();
  for (const { game, side } of opponentGames(games, opponentId, range)) {
    const name = game.teams[side].champions[position];
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const best = [...counts.entries()].sort(([nameA, a], [nameB, b]) => b - a || nameA.localeCompare(nameB))[0];
  return best ? best[0] : null;
}

function pickLaneSet(lane: Lane, champions: GameRecord["teams"]["blue"]["champions"]): LaneSet {
  const set: LaneSet = {};
  for (const position of LANE_POSITIONS[lane]) set[position] = champions[position];
  return set;
}

export interface UsualPick {
  set: LaneSet;
  /** Games in which the opponent played exactly this set. */
  games: number;
  /** Finished games of the opponent in the range, the denominator of the share. */
  total: number;
  /** The other sets, most played first: the usual pick is a plurality, rarely a majority. */
  others: { set: LaneSet; games: number }[];
}

/**
 * What the opponent is expected to play in a lane: the lane set they used most often in the range
 * (the most recent patch breaks a tie). Null when the opponent has no finished game in the range.
 * `others` lists the runners-up so the screen can say how strong the usual pick really is.
 */
export function expectedOpponentSet(
  games: readonly GameRecord[],
  opponentId: string,
  lane: Lane,
  range: PatchRange,
): UsualPick | null {
  const tally = new Map<string, { set: LaneSet; count: number; latest: string }>();
  let total = 0;
  for (const { game, side } of opponentGames(games, opponentId, range)) {
    total += 1;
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
  if (!best) return null;
  return {
    set: best.set,
    games: best.count,
    total,
    others: ranked.slice(1).map(([, entry]) => ({ set: entry.set, games: entry.count })),
  };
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
  // A champion cannot be on both teams in one game, so the opponent's own pick never fills a slot.
  const taken = new Set(theirs ? Object.values(theirs) : []);
  const fill = (position: Position) => (pool[position] ?? []).filter((name) => !taken.has(name));

  if (lane !== "bot") {
    const position = LANE_POSITIONS[lane][0]!;
    const names = rank(complete, (set) => set[position] ?? "").map((entry) => entry.item[position]!);
    const filler = fill(position).filter((name) => !names.includes(name));
    const [a = "", b = ""] = [...names, ...filler];
    return { slots: [{ [position]: a }, { [position]: b }] };
  }

  const adcPool = fill("adc");
  const supportPool = fill("support");
  // The ADC faced most often (over all pairs it came in), then the supports that came with it most often.
  const adc = rank(complete, (set) => set.adc ?? "")[0]?.item.adc ?? adcPool[0] ?? "";
  const supports = rank(
    complete.filter((set) => set.adc === adc),
    (set) => set.support ?? "",
  ).map((entry) => entry.item.support!);
  // The same champion cannot be both ADC and support of one team (some champions are played in both roles).
  const filler = supportPool.filter((name) => name !== adc && !supports.includes(name));
  const [a = "", b = ""] = [...supports, ...filler];
  return {
    slots: [
      { adc, support: a },
      { adc, support: b },
    ],
    fixed: "adc",
  };
}
