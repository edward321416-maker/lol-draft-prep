/**
 * Every string the screen shows lives in this file (English) and in ko.ts (Korean).
 * To add a locale, copy this object, translate it, and register it in index.tsx.
 * Strings that need numbers or names are small functions.
 */
export const en = {
  appName: "Cloud9 Draft Prep",
  pageTitle: "Lane scouting",
  skipToContent: "Skip to the lane comparison",
  loading: "Loading games…",
  error: {
    body: "Something went wrong while drawing the screen. Reloading usually fixes it; your saved memos are kept.",
    reload: "Reload",
  },
  loadFailed: (message: string) => `Could not load the games: ${message}`,
  noGames: "The data source holds no games.",

  source: {
    virtual: "Virtual data",
    local: "Local data",
    localDetail: (games: number, skipped: number) =>
      `Local data · ${games} ${games === 1 ? "game" : "games"}${skipped > 0 ? `, ${skipped} skipped` : ""}`,
    virtualHint: "Teams, leagues and games are invented for this demo.",
  },
  language: { label: "Language", switchTo: "한국어" },

  conditions: {
    group: "Match conditions",
    opponent: "Opponent",
    opponentOption: (team: string, league: string) => `${team} · ${league}`,
    patchFrom: "Patches from",
    patchTo: "to",
    patchToAria: "Patches up to",
    windowGroup: "Jungler window",
    windowLabel: "Jungler window",
    windowOption: (seconds: number) => `First ${seconds / 60} min`,
    windowName: (seconds: number) => `${seconds / 60} min`,
    windowHint:
      "The first minutes of game clock in which the opponent jungler's visits and fights are counted. Gold leads are snapshots at 10:00 and 15:00 and do not change with it.",
  },

  position: {
    top: "Top",
    jungle: "Jungle",
    mid: "Mid",
    adc: "ADC",
    support: "Support",
  },
  lane: { top: "Top", mid: "Mid", bot: "Bot" },
  lanesGroup: "Lanes to compare",
  versus: "vs",

  laneCard: {
    unit: (window: string) => `Opponent jungler came or fought · first ${window}`,
    pressure: "Jungler pressure",
    pressureInterval: (low: number, high: number) => `95% ${low}–${high}%`,
    pressureVerdict: { above: "above league", below: "below league", inline: "in line with league" },
    pressureValue: (n: number, total: number) => `${n} / ${total} games`,
    pressureLeague: (percent: number) => `league ${percent}%`,
    pressureNone: "no games in range",
    pressureFew: "few games",
    pressureTitle: (window: string) =>
      `Share of the opponent's games in the patch range (this lane confirmed, early data judgeable) in which its jungler came to the lane or fought there in the first ${window}. The interval is a Wilson 95% interval; "in line with league" means the league's share lies inside it, so the gap may be noise. League: the same share for every team of the league.`,
    noGames: "No games",
    notEnoughData: "Not enough data",
    judgeableOfMatched: (judgeable: number, matched: number) => `${judgeable} of ${matched} judgeable`,
    matchedOnly: (matched: number) => `${matched} matched`,
    reference: (n: number) => `League reference: ${n} ${n === 1 ? "game" : "games"}`,
    noReference: "None in the league",
    noOpponentPick: "No opponent games in these patches",
  },

  candidates: {
    title: (lane: string) => `${lane} candidates`,
    against: (theirs: string) => `Opponent plays ${theirs}`,
    usual: (theirs: string, count: number, total: number) =>
      `Usual pick ${theirs} · ${count} of ${total} ${total === 1 ? "game" : "games"}`,
    usualTie: (others: string) => `tied with ${others}`,
    usualNext: (others: string) => `next: ${others}`,
    few: "few games",
    fixedNote: (champion: string, position: string) => `${champion} held as ${position}`,
    slot: { 0: "A", 1: "B" },
    pick: (slot: string, position: string) => `Candidate ${slot} ${position}`,
    games: (n: number) => (n === 1 ? "game" : "games"),
    viewGames: "View games",
    selected: "Selected",
    countLabel: "their jungler came",
    countScope: (team: string) => `${team} games with this exact matchup`,
    judgeableShort: (judgeable: number, matched: number) => `${judgeable} of ${matched} judgeable`,
    compare: (lane: string) => `Compare two ${lane} champions`,
    noMatch: "0 own games with this matchup",
    judgeableOfMatched: (judgeable: number, matched: number) =>
      `${judgeable} of ${matched} matched games judgeable`,
    allUnjudgeable: (matched: number) => `Not enough early data in ${matched} ${matched === 1 ? "game" : "games"}`,
    reference: (n: number) => `League reference: ${n} ${n === 1 ? "game" : "games"} by other teams, not counted above`,
    noReference: "No game in the league has this exact matchup",
    unit: (window: string) =>
      `Opponent jungler came to the lane or fought in the first ${window} / matched games whose early game can be judged`,
    holdLabel: "Hold fixed",
    heldChampion: (position: string) => `Held ${position}`,
    empty: "The opponent has no finished games in these patches, so there is no usual pick to compare against.",
    lead: {
      group: "Gold lead at 10:00 · control group",
      groupAdc: "ADC gold lead at 10:00 · control group",
      scope: (n: number, pool: string) => `${n} ${n === 1 ? "game" : "games"} by any team · ${pool}`,
      shared: "One number for both candidates: they have the same ADC",
      showDetails: "Show intervals and 15:00",
      hideDetails: "Hide intervals and 15:00",
      games: (n: number) => `${n} ${n === 1 ? "game" : "games"}`,
      interval: (low: string, high: string) => `95% [${low}, ${high}]`,
      pair: (ours: string, theirs: string) => `${ours} vs ${theirs}`,
      poolAll: "all leagues",
      few: "few games",
      none: (pair: string) => `No games with ${pair}`,
      at900: (value: string) => `At 15:00 ${value}`,
      unit: "Gold lead (control group): the candidate minus the opponent's usual pick (ADC against ADC in the bot lane), over games by any team with exactly that pair of champions in the patch range, not the opponent's own games counted above. Plus means the candidate is ahead. It is a snapshot at 10:00 and 15:00, whatever the jungler window is.",
      title:
        "Mean gold lead of the candidate over the opponent's usual pick (ADC against ADC in the bot lane) at 10:00 of game clock, from games with exactly this pair of champions (any team, either side) in the patch range. The pool is the opponent's league; with fewer than 5 games it widens to all leagues.",
    },
  },

  evidence: {
    title: "Match scene",
    gameSelect: "Evidence game",
    gameOption: (teams: string, game: number, patch: string, status: string, reference: boolean) =>
      `${reference ? "League reference · " : ""}${teams} · Game ${game} · ${patch} · ${status}`,
    status: {
      fightAt: (clock: string) => `Jungler first involved ${clock}`,
      noFight: "No fight recorded",
      coverage: "Not enough early data",
      laneUnclear: "Lane unclear",
      laneSwapped: "Lane swap",
    },
    emptyNone:
      "No game in the opponent's league has this exact matchup in these patches. Pick another candidate or widen the patch range.",
    emptyNoPick: "There is nothing to compare: the opponent has no finished games in these patches.",
    referenceLabel: "League reference",
    referenceLine: (teams: string, patch: string) => `League reference · ${teams} · Patch ${patch}`,
    referenceNote: "Other teams' game. The opponent's own count stays at 0.",
    gameFacts: (blue: string, red: string, game: number, patch: string, league: string) =>
      `${blue} (blue) vs ${red} (red) · Game ${game} · Patch ${patch} · ${league}`,
    verdict: {
      involved: (champion: string, clocks: string[]) =>
        clocks.length === 1
          ? `Opponent jungler (${champion}) came to the lane or fought there at ${clocks[0]}.`
          : `Opponent jungler (${champion}) came to the lane or fought there ${clocks.length} times: ${clocks.join(", ")}.`,
      noFight: (window: string) => `No jungler visit or fight recorded in this lane in the first ${window}.`,
      coverage: (until: string) =>
        `Not enough early data: this game is recorded only up to ${until}, so a missing fight proves nothing.`,
      laneUnclear: "Lane assignment is unclear for this game, so it is left out of the count.",
      laneSwapped: "A lane swap was seen in this game, so it is left out of the count.",
    },
    memoMissing: "The game from this memo is not in the current results. Check the opponent, patches and candidates.",
  },

  map: {
    label: "Positions sketch",
    sceneLabel: "Scene",
    ariaLabel: (clock: string, summary: string) => `Positions at ${clock}. ${summary}`,
    key: { ours: "Candidates", theirs: "Opponent" },
    noPosition: "No positions recorded at this moment",
    noScene: "No event in this lane to place on the map.",
    noSceneTracked: (from: string) => `No event in this lane to place on the map. Movement is tracked from ${from}.`,
    beforeTracking: (until: string) => `Before ${until} the feed tracks no movement: this is a single snapshot.`,
    others: "Dimmed players were not part of the event.",
    notObserved: (list: string) => `Not observed: ${list}`,
    laneName: { top: "TOP", mid: "MID", bot: "BOT" },
  },

  timeline: {
    group: "Scenes before and after the fight",
    empty: "No events are recorded in this lane for this game.",
    gankOpponent: "Opponent jungler arrives",
    gankCandidate: "Candidate-side jungler arrives",
    noPositionTag: "No position",
    snapshotTag: "Single snapshot",
    gapBand: (until: string) => `0:00–${until} · no tracked movement`,
    jungleTag: "Jungler joins",
    zone: { lane: "in lane", river: "in the river", jungle: "in the jungle", base: "at base" },
    type: {
      kill: "Kill",
      fight: "Fight",
      dive: "Tower dive",
      gank: "Jungler arrives",
      standoff: "Lane standoff",
      rotation: "Jungler on the move",
      ward: "Ward placed",
      objective: "Objective",
    },
  },

  playback: {
    play: "▶ Play",
    pause: "Ⅱ Pause",
    previous: "Previous scene",
    next: "Next scene",
    slider: "Scene",
    position: (clock: string, index: number, total: number) => `${clock} · scene ${index} / ${total}`,
    valueText: (clock: string, label: string) => `${clock} ${label}`,
  },

  memo: {
    label: (lane: string) => `${lane} draft memo`,
    placeholder: "Write the candidate and your plan",
    save: "Save memo",
    attached: (evidence: string) => `Saved with: ${evidence}`,
    attachedNone: "No evidence game is open; the memo is saved without one.",
    saved: "Memo saved with the game and time shown above.",
    savedSessionOnly:
      "Saved on this screen only. Browser storage is blocked here, so the memo will disappear when you reload or close the page.",
    memoryOnlyNote:
      "Browser storage is blocked here. Memos are kept only in this screen's memory and disappear when you reload or close the page.",
    emptyText: "Write a note before saving.",
    listTitle: "Saved memos",
    listEmpty: "No saved memos yet.",
    evidenceLine: (teams: string, patch: string, game: number, clock: string) =>
      `${teams} · Patch ${patch} · Game ${game} · scene ${clock}`,
    noEvidence: "No evidence game",
    reopen: "Reopen",
    remove: "Delete",
    reopened: (opponent: string) => `Reopened the memo for ${opponent}.`,
    setsLine: (ours: string, theirs: string) => `${ours} vs ${theirs}`,
    savedAt: (date: string) => `Saved ${date}`,
    ariaItem: (opponent: string, lane: string) => `Memo: ${opponent}, ${lane}`,
  },

  decision: {
    edgeTitle: "Gold lead edge",
    clear: (slot: string, ahead: string, behind: string) =>
      `${slot} is clearly ahead on gold at 10:00 (${ahead} against ${behind}); the intervals do not overlap.`,
    slight: (slot: string, ahead: string, behind: string) =>
      `${slot} is ahead on gold at 10:00 (${ahead} against ${behind}), but the intervals overlap: the gap may be noise.`,
    same: "Both candidates have the same ADC, so the gold lead is one shared number and cannot tell them apart.",
    population:
      "The two gold leads come from different game sets (this league and all leagues), so no edge is claimed.",
    few: "Fewer than five games behind one of the leads: no edge either way.",
    missing: "No gold lead to compare.",
    level: "The two gold leads are equal.",
    showScenes: "Show scenes",
    showingScenes: "Showing scenes",
    columns: {
      lane: "Lane",
      usual: "Opponent",
      candidateA: "Candidate A",
      candidateB: "Candidate B",
      edge: "Edge",
    },
  },

  footer: {
    dataNote: "The demo data is virtual: teams, leagues and games are invented. GRID data is not included.",
    demoNote:
      "Offline demo: this one file holds the app and the virtual games. It sends nothing anywhere; memos stay in this browser under a name of their own.",
  },
};

type Widen<T> = T extends (...args: infer A) => string
  ? (...args: A) => string
  : T extends string
    ? string
    : { [K in keyof T]: Widen<T[K]> };

export type Messages = Widen<typeof en>;
