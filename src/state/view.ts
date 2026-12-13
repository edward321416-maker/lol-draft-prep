import { analyzeLane, type LaneAnalysis } from "../logic/analysis.ts";
import type { JudgedMatch } from "../logic/judge.ts";
import { listPatches } from "../logic/patch.ts";
import { buildScenes, defaultScene, type Scene } from "../logic/scenes.ts";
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
  /** The champion set of the active candidate in each lane. */
  ours: Record<Lane, LaneSet>;
  current: LaneAnalysis;
  /** Both candidates of the selected lane, for the candidate comparison. */
  candidates: [LaneAnalysis, LaneAnalysis];
  evidence: EvidenceView;
}

export function deriveView(games: readonly GameRecord[], state: AppState): AppView {
  const everyone = listTeams(games);
  const teams = opponentChoices(everyone);
  const opponent = everyone.find((team) => team.id === state.opponentId);
  const target = { id: state.opponentId, league: opponent?.league ?? "" };

  const analyses = {} as Record<Lane, LaneAnalysis>;
  const ours = {} as Record<Lane, LaneSet>;
  for (const lane of LANES) {
    const laneState = state.lanes[lane];
    ours[lane] = laneState.slots[laneState.active];
    analyses[lane] = analyzeLane(games, target, lane, ours[lane], state.range);
  }

  const current = analyses[state.lane];
  const currentSlots = state.lanes[state.lane].slots;
  const candidates = currentSlots.map((slot, index) =>
    index === state.lanes[state.lane].active ? current : analyzeLane(games, target, state.lane, slot, state.range),
  ) as [LaneAnalysis, LaneAnalysis];
  const rows = current.rows;
  const chosen = state.evidence.gameId ? rows.find((r) => r.game.gameId === state.evidence.gameId) : undefined;
  const row = chosen ?? rows[0] ?? null;
  const scenes = row ? buildScenes(row.game, state.lane, row.opponentSide) : [];
  const picked =
    state.evidence.eventIndex === null
      ? undefined
      : scenes.find((scene) => scene.eventIndex === state.evidence.eventIndex);
  const scene = picked ?? defaultScene(scenes) ?? null;

  return {
    teams,
    ownLeague: everyone.find((team) => team.own)?.league,
    patches: listPatches(games),
    opponent,
    analyses,
    ours,
    current,
    candidates,
    evidence: {
      rows,
      row,
      scenes,
      scene,
      missing: state.evidence.gameId !== null && chosen === undefined,
    },
  };
}
