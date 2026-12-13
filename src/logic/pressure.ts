import { DEFAULT_WINDOW_SECONDS, SIDES, type GameRecord, type Lane } from "../model/game-record.ts";
import { judgeLane } from "./judge.ts";
import { inPatchRange, type PatchRange } from "./patch.ts";
import { wilsonInterval, type ShareInterval } from "./sample.ts";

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
 * How often a team's jungler came to a lane or fought there inside the window [0, windowSeconds], whatever the matchup:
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
  windowSeconds: number = DEFAULT_WINDOW_SECONDS,
): LanePressure {
  const team: Share = { involved: 0, judged: 0 };
  const inLeague: Share = { involved: 0, judged: 0 };
  for (const game of games) {
    if (game.status !== "finished" || !inPatchRange(game.patch, range)) continue;
    for (const side of SIDES) {
      const own = game.teams[side].id === opponentId;
      const counted = game.league === league;
      if (!own && !counted) continue;
      const judgement = judgeLane(game, side, lane, windowSeconds);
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

export type PressureVerdict = "above" | "below" | "inline";

export interface PressureSummary {
  /** The opponent's share and the league's share, 0..1; null when nothing was judged. */
  teamShare: number | null;
  leagueShare: number | null;
  /** Wilson 95% interval of the opponent's share. */
  interval: ShareInterval | null;
  /**
   * Where the league's share lies against that interval: "above" when the opponent's jungler comes more often than
   * the league's, "below" when less often, "inline" when the league's share is inside the interval (the gap may be noise).
   */
  verdict: PressureVerdict | null;
}

export function describePressure(pressure: LanePressure): PressureSummary {
  const teamShare = shareOf(pressure.team);
  const leagueShare = shareOf(pressure.league);
  const interval = wilsonInterval(pressure.team.involved, pressure.team.judged);
  let verdict: PressureVerdict | null = null;
  if (interval && teamShare !== null && leagueShare !== null) {
    verdict = leagueShare < interval.low ? "above" : leagueShare > interval.high ? "below" : "inline";
  }
  return { teamShare, leagueShare, interval, verdict };
}
