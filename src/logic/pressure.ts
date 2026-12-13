import { SIDES, type GameRecord, type Lane } from "../model/game-record.ts";
import { judgeLane } from "./judge.ts";
import { inPatchRange, type PatchRange } from "./patch.ts";

/** A share of games: `involved` out of `judged`. */
export interface Share {
  involved: number;
  judged: number;
}

export interface LanePressure {
  /** The opponent's own games. */
  team: Share;
  /** Every team of the opponent's league, in the same range. */
  league: Share;
}

export function shareOf(share: Share): number | null {
  return share.judged === 0 ? null : share.involved / share.judged;
}

/**
 * How often a team's jungler came to a lane or fought there inside the early window, whatever the matchup:
 * over the games of the patch range in which that lane is confirmed and can be judged. A game counts once per
 * team. A visit (`gank`), a kill, a fight or a dive with the jungler in it all count (see judgeLane).
 * The league share covers every team of the league, the opponent included.
 */
export function lanePressure(
  games: readonly GameRecord[],
  opponentId: string,
  league: string,
  lane: Lane,
  range: PatchRange,
): LanePressure {
  const team: Share = { involved: 0, judged: 0 };
  const inLeague: Share = { involved: 0, judged: 0 };
  for (const game of games) {
    if (game.status !== "finished" || !inPatchRange(game.patch, range)) continue;
    for (const side of SIDES) {
      const own = game.teams[side].id === opponentId;
      const counted = game.league === league;
      if (!own && !counted) continue;
      const judgement = judgeLane(game, side, lane);
      if (judgement.state === "insufficient") continue;
      const involved = judgement.state === "involved" ? 1 : 0;
      if (own) {
        team.judged += 1;
        team.involved += involved;
      }
      if (counted) {
        inLeague.judged += 1;
        inLeague.involved += involved;
      }
    }
  }
  return { team, league: inLeague };
}
