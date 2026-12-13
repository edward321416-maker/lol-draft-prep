import { SIDES, type GameRecord } from "../model/game-record";

export interface TeamSummary {
  id: string;
  name: string;
  league: string;
  /** Finished games of this team in the data. */
  games: number;
}

/** Teams in the data, by name. A team's league is the one it played most games in. */
export function listTeams(games: readonly GameRecord[]): TeamSummary[] {
  const byTeam = new Map<string, { name: string; leagues: Map<string, number>; games: number }>();
  for (const game of games) {
    for (const side of SIDES) {
      const team = game.teams[side];
      const entry = byTeam.get(team.id) ?? { name: team.name, leagues: new Map(), games: 0 };
      entry.leagues.set(game.league, (entry.leagues.get(game.league) ?? 0) + 1);
      if (game.status === "finished") entry.games += 1;
      byTeam.set(team.id, entry);
    }
  }
  return [...byTeam.entries()]
    .map(([id, entry]) => {
      const [league = ""] = [...entry.leagues.entries()].sort(
        ([nameA, a], [nameB, b]) => b - a || nameA.localeCompare(nameB),
      )[0] ?? [""];
      return { id, name: entry.name, league, games: entry.games };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The team with the most finished games (name breaks a tie): the one with the most to look at. */
export function defaultOpponent(teams: readonly TeamSummary[]): TeamSummary | undefined {
  return [...teams].sort((a, b) => b.games - a.games || a.name.localeCompare(b.name))[0];
}
