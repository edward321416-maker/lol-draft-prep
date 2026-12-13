import type { JudgedMatch } from "../logic/judge";
import { formatClock, type Scene } from "../logic/scenes";
import type { Messages } from "../i18n/en";
import { LANE_POSITIONS, otherSide, type GameRecord, type Lane, type LaneSet, type Position } from "../model/game-record";

/** The name to show for a champion; the screen passes the locale-aware one from `useChampionName`. */
export type NameOf = (name: string) => string;
const asRecorded: NameOf = (name) => name;

/** "Ezreal · Braum" for the bot lane, "Renekton" for top and mid. */
export function setLabel(lane: Lane, set: LaneSet | null, nameOf: NameOf = asRecorded): string {
  if (!set) return "";
  return LANE_POSITIONS[lane]
    .map((position) => set[position])
    .filter((name): name is string => Boolean(name))
    .map(nameOf)
    .join(" · ");
}

export function teamsLabel(game: GameRecord, versus: string): string {
  return `${game.teams.blue.name} ${versus} ${game.teams.red.name}`;
}

/** Short state of one evidence game, used in the game list. */
export function rowStatus(t: Messages, row: JudgedMatch, lane: Lane): string {
  const { judgement, game } = row;
  if (judgement.state === "involved") return t.evidence.status.fightAt(formatClock(judgement.fights[0]!.t));
  if (judgement.state === "no_fight") return t.evidence.status.noFight;
  if (judgement.reason === "lane") {
    return game.laneAssignment[lane] === "swapped" ? t.evidence.status.laneSwapped : t.evidence.status.laneUnclear;
  }
  return t.evidence.status.coverage;
}

export function gameOptionLabel(t: Messages, row: JudgedMatch, lane: Lane): string {
  return t.evidence.gameOption(
    teamsLabel(row.game, t.versus),
    row.game.gameNumber,
    row.game.patch,
    rowStatus(t, row, lane),
    row.scope === "league",
  );
}

export function sceneTitle(t: Messages, scene: Scene): string {
  // A visit by the candidate side's jungler is on the timeline too, but it is not what the counts measure.
  const type =
    scene.event.type === "gank"
      ? scene.engages
        ? t.timeline.gankOpponent
        : t.timeline.gankCandidate
      : t.timeline.type[scene.event.type];
  return `${type} · ${t.timeline.zone[scene.event.zone]}`;
}

/** Champion names of the players named in a scene, opponent first. */
export function sceneParticipants(
  t: Messages,
  game: GameRecord,
  opponentSide: JudgedMatch["opponentSide"],
  scene: Scene,
  nameOf: NameOf = asRecorded,
): string {
  const ours = otherSide(opponentSide);
  const names = (side: typeof opponentSide) =>
    scene.event.participants[side].map((position: Position) => nameOf(game.teams[side].champions[position]));
  const parts: string[] = [];
  const theirList = names(opponentSide);
  const ourList = names(ours);
  if (theirList.length) parts.push(`${t.map.key.theirs}: ${theirList.join(", ")}`);
  if (ourList.length) parts.push(`${t.map.key.ours}: ${ourList.join(", ")}`);
  return parts.join(" · ");
}

/** A number with its sign for a lead: +138, -52, 0. */
export function signed(value: number): string {
  const rounded = Math.round(value);
  return rounded > 0 ? `+${rounded}` : String(rounded);
}
