import { SIDES, type GameRecord } from "../model/game-record.ts";
import { comparePatch } from "./patch.ts";

/** The team the app is used by. It is never an opponent. */
export const OWN_TEAM_NAME = /^cloud9\b/i;

export interface TeamSummary {
  id: string;
  /** The team's latest name in the data: teams get renamed ("Team Liquid" became "Team Liquid Alienware"). */
  name: string;
  league: string;
  /** Finished games of this team in the data. */
  games: number;
  /** The coach's own team. */
  own: boolean;
}

interface Tally {
  names: Map<string, string>; // name -> latest patch it was used in
  leagues: Map<string, number>;
  games: number;
}

/**
 * Teams in the data, by name. A team is its id; its name is the one it used in the newest patch,
 * and its league is the one it played most games in.
 */
export function listTeams(games: readonly GameRecord[]): TeamSummary[] {
  const byTeam = new Map<string, Tally>();
  for (const game of games) {
    for (const side of SIDES) {
      const team = game.teams[side];
      const entry = byTeam.get(team.id) ?? { names: new Map(), leagues: new Map(), games: 0 };
      const seen = entry.names.get(team.name);
      if (seen === undefined || comparePatch(game.patch, seen) > 0) entry.names.set(team.name, game.patch);
      entry.leagues.set(game.league, (entry.leagues.get(game.league) ?? 0) + 1);
      if (game.status === "finished") entry.games += 1;
      byTeam.set(team.id, entry);
    }
  }
  return [...byTeam.entries()]
    .map(([id, entry]) => {
      const [name = id] =
        [...entry.names.entries()].sort(([nameA, a], [nameB, b]) => comparePatch(b, a) || nameA.localeCompare(nameB))[0] ?? [];
      const [league = ""] =
        [...entry.leagues.entries()].sort(([nameA, a], [nameB, b]) => b - a || nameA.localeCompare(nameB))[0] ?? [];
      const own = [...entry.names.keys()].some((candidate) => OWN_TEAM_NAME.test(candidate));
      return { id, name, league, games: entry.games, own };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Everyone the coach can prepare for. */
export function opponentChoices(teams: readonly TeamSummary[]): TeamSummary[] {
  return teams.filter((team) => !team.own);
}

/**
 * The opponent to open first: the team the coach's own team met most often, else the team with the most
 * finished games (name breaks a tie).
 */
export function defaultOpponent(
  teams: readonly TeamSummary[],
  games: readonly GameRecord[] = [],
): TeamSummary | undefined {
  const choices = opponentChoices(teams);
  const ownIds = new Set(teams.filter((team) => team.own).map((team) => team.id));
  const met = new Map<string, number>();
  for (const game of games) {
    const sides = SIDES.map((side) => game.teams[side].id);
    const own = sides.find((id) => ownIds.has(id));
    if (!own || game.status !== "finished") continue;
    const other = sides.find((id) => id !== own);
    if (other) met.set(other, (met.get(other) ?? 0) + 1);
  }
  return [...choices].sort(
    (a, b) => (met.get(b.id) ?? 0) - (met.get(a.id) ?? 0) || b.games - a.games || a.name.localeCompare(b.name),
  )[0];
}

export interface LeagueGroup {
  league: string;
  teams: TeamSummary[];
}

/** Opponents grouped by league for the picker: the coach's own league first, then by name. */
export function groupByLeague(teams: readonly TeamSummary[], ownLeague?: string): LeagueGroup[] {
  const groups = new Map<string, TeamSummary[]>();
  for (const team of teams) groups.set(team.league, [...(groups.get(team.league) ?? []), team]);
  return [...groups.entries()]
    .map(([league, members]) => ({ league, teams: members }))
    .sort(
      (a, b) =>
        Number(b.league === ownLeague) - Number(a.league === ownLeague) || a.league.localeCompare(b.league),
    );
}
