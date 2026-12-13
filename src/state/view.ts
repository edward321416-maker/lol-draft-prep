import { analyzeLane, type LaneAnalysis } from "../logic/analysis.ts";
import type { JudgedMatch } from "../logic/judge.ts";
import { listPatches } from "../logic/patch.ts";
import { lanePressure, type LanePressure } from "../logic/pressure.ts";
import { buildScenes, defaultScene, sceneForEvent, type Scene } from "../logic/scenes.ts";
import { listTeams, opponentChoices, type TeamSummary } from "../logic/teams.ts";
import { LANES, type GameRecord, type Lane, type LaneSet } from "../model/game-record.ts";
import type { AppState } from "./app.ts";

export interface EvidenceView {
  /** Games to choose from, best first. */
  rows: JudgedMatch[];
  row: JudgedMatch | null;
  scenes: Scene[];
  scene: Scene | null;
  /** The game a memo asked for is not in the current list (the data or the filters changed). */
  missing: boolean;
}

export interface AppView {
  /** Everyone the coach can prepare for (the coach's own team is not in the list). */
  teams: TeamSummary[];
  /** League of the coach's own team, so the picker can list it first. */
  ownLeague: string | undefined;
  patches: string[];
  opponent: TeamSummary | undefined;
  analyses: Record<Lane, LaneAnalysis>;
  /** How often the opponent's jungler came or fought in each lane, over all its games, with the league's share. */
  pressures: Record<Lane, LanePressure>;
  /** False when no record carries `laneLeads`: the candidate cards then leave the gold lead out. */
  hasLeads: boolean;
  /** The champion set of the active candidate in each lane. */
  ours: Record<Lane, LaneSet>;
  current: LaneAnalysis;
  /** Both candidates of the selected lane, for the candidate comparison. */
  candidates: [LaneAnalysis, LaneAnalysis];
  /** Both candidates of every lane, for layouts that show all six at once. */
  candidatesByLane: Record<Lane, [LaneAnalysis, LaneAnalysis]>;
  evidence: EvidenceView;
}

const leadsCache = new WeakMap<readonly GameRecord[], boolean>();

function anyLeads(games: readonly GameRecord[]): boolean {
  let known = leadsCache.get(games);
  if (known === undefined) {
    known = games.some((game) => game.laneLeads !== undefined);
    leadsCache.set(games, known);
  }
  return known;
}

export function deriveView(games: readonly GameRecord[], state: AppState): AppView {
  const everyone = listTeams(games);
  const teams = opponentChoices(everyone);
  const opponent = everyone.find((team) => team.id === state.opponentId);
  const target = { id: state.opponentId, league: opponent?.league ?? "" };

  const analyses = {} as Record<Lane, LaneAnalysis>;
  const pressures = {} as Record<Lane, LanePressure>;
  const ours = {} as Record<Lane, LaneSet>;
  for (const lane of LANES) {
    pressures[lane] = lanePressure(games, state.opponentId, target.league, lane, state.range, state.window);
    const laneState = state.lanes[lane];
    ours[lane] = laneState.slots[laneState.active];
    analyses[lane] = analyzeLane(games, target, lane, ours[lane], state.range, state.window);
  }

  const current = analyses[state.lane];
  const candidatesByLane = {} as Record<Lane, [LaneAnalysis, LaneAnalysis]>;
  for (const lane of LANES) {
    const laneState = state.lanes[lane];
    candidatesByLane[lane] = laneState.slots.map((slot, index) =>
      index === laneState.active ? analyses[lane] : analyzeLane(games, target, lane, slot, state.range, state.window),
    ) as [LaneAnalysis, LaneAnalysis];
  }
  const candidates = candidatesByLane[state.lane];
  const rows = current.rows;
  const chosen = state.evidence.gameId ? rows.find((r) => r.game.gameId === state.evidence.gameId) : undefined;
  const row = chosen ?? rows[0] ?? null;
  const scenes = row ? buildScenes(row.game, state.lane, row.opponentSide, state.window) : [];
  const picked =
    row && state.evidence.eventIndex !== null
      ? sceneForEvent(row.game, scenes, state.evidence.eventIndex)
      : undefined;
  const scene = picked ?? defaultScene(scenes) ?? null;

  return {
    teams,
    ownLeague: everyone.find((team) => team.own)?.league,
    patches: listPatches(games),
    opponent,
    analyses,
    pressures,
    hasLeads: anyLeads(games),
    ours,
    current,
    candidates,
    candidatesByLane,
    evidence: {
      rows,
      row,
      scenes,
      scene,
      missing: state.evidence.gameId !== null && chosen === undefined,
    },
  };
}
