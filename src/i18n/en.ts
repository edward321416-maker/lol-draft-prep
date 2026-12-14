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
    patchFrom: "Patches",
    patchTo: "to",
    patchToAria: "Patches up to",
    windowGroup: "Jungler window",
    windowLabel: "Window",
    windowOption: (seconds: number) => `First ${seconds / 60} min`,
    windowName: (seconds: number) => `${seconds / 60} min`,
    windowHint:
      "The first minutes of game clock in which the opponent jungler's visits and fights are counted. Gold leads are snapshots at 10:00 and 15:00 and do not change with it.",
  },

  nav: {
    label: "Screens",
    lanes: "Lane compare",
    board: "Ban-pick board",
    scene: "Match Scene",
  },

  screens: {
    lanes: {
      title: "Which lane does their jungler visit most?",
      meta: (team: string, from: string, to: string, window: string) => `${team} · Patches ${from}–${to} · first ${window}`,
      reviewDraft: (lane: string) => `Review ${lane} draft →`,
      openScene: (lane: string) => `${lane} scenes →`,
      basis: "Opponent baseline pick",
      jungleBasis: "Opponent jungler",
      pressureLabel: "Jungler pressure",
    },
    footnote: "Jungler involvement counts a lane visit or a fight. Games with too little early data are left out of the denominator.",
  },

  board: {
    title: (position: string) => `Who fills the ${position} slot?`,
    meta: (confirmed: number, from: string, to: string, window: string) =>
      `Set 1 mock draft · ${confirmed} of 5 picks confirmed · Patches ${from}–${to} · first ${window}`,
    ours: "Blue",
    theirs: "Red",
    ourTeam: "Our team",
    slotLabel: (position: string) => `${position} slot`,
    status: {
      confirmed: "Confirmed",
      reviewing: "Reviewing",
      empty: "Open",
      baseline: "Usual pick",
      conflict: "Same as their pick",
    },
    order: (n: number) => `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"}`,
    release: (name: string) => `Release the pick: ${name}`,
    bansTitle: "Banned champions",
    bansCount: (n: number, max: number) => `${n}\u00a0/\u00a0${max} bans`,
    banSlotEmpty: (team: string) => `Add a ban for ${team}`,
    banRemove: (name: string) => `Remove the ban: ${name}`,
    banned: "Ban",
    centerTitle: (lane: string) => `${lane} combination`,
    jungleTitle: "Jungle slot",
    jungleNote: "The jungle has no lane comparison. Preview a champion below and confirm it.",
    windowTag: (window: string) => `Jungler in first ${window}`,
    candidate: (slot: string) => `Candidate ${slot}`,
    previewing: "Previewing",
    previewNote: "Switching candidates only previews. Nothing is confirmed until you press Confirm.",
    cardOwn: (involved: number, judged: number) => `${involved}\u00a0/\u00a0${judged}`,
    cardOwnLabel: "games the jungler came",
    cardOwnScope: (n: number) => `Opponent games: ${n}`,
    cardNone: "0\u00a0opponent games",
    cardReference: (n: number) => `League reference: ${n}`,
    cardNoReference: "No league reference",
    cardFew: "few games",
    cardUnjudgeable: "Not enough early data",
    sourceOwn: "Opponent's games",
    sourceReference: "League reference",
    summaryOwn: (involved: number, judged: number) => `The jungler came in ${involved} of ${judged} judgeable games`,
    summaryReference: (n: number) => `The opponent has no game with this matchup. ${n} ${n === 1 ? "game" : "games"} by other teams in the same league can be opened as a reference; they are not added to the opponent's numbers.`,
    summaryEmpty: "No game with this matchup in the opponent's league either.",
    summaryNoPick: "The opponent has no finished games in these patches, so there is nothing to compare.",
    firstInvolvement: (name: string, clock: string) => `${name} first involved ${clock}`,
    noInvolvement: "No jungler involvement recorded in this game",
    openScene: "Open the scene",
    confirm: (name: string, position: string) => `Confirm ${name} as ${position}`,
    confirmed: (name: string) => `${name} is confirmed`,
    confirmBlocked: (reason: string) => `Cannot confirm: ${reason}`,
    noPreview: "Pick a champion to preview",
    undo: "Undo",
    undoLast: "Undo the last change",
    undoEmpty: "Nothing to undo",
    toLanes: "Compare the three lanes →",
    hint: "Click a champion to preview it. Only Confirm changes the picks. Picks and bans stay only while this page is open.",
  },

  chooser: {
    title: "Choose a champion",
    positions: "Position",
    allPositions: "All",
    mode: "What a click does",
    modePick: "Candidate",
    modeBanOurs: "Our ban",
    modeBanTheirs: "Their ban",
    fillsSlot: (slot: string) => `Fills candidate ${slot}`,
    search: "Search by name (English or Korean)",
    searchPlaceholder: "Search champions",
    showExcluded: "Also show champions that cannot be chosen",
    none: "No champion matches.",
    tile: {
      previewing: "Previewing",
      candidateA: "Candidate A",
      candidateB: "Candidate B",
      confirmed: "Confirmed",
      available: "Available",
      ourPick: "Our pick",
      theirPick: "Their pick",
      ourBan: "Our ban",
      theirBan: "Their ban",
      banFull: "Bans full",
      banned: "Banned",
    },
    reason: {
      ourPick: (position: string) => `Already our ${position} pick`,
      theirPick: (position: string) => `The opponent plays it (${position})`,
      ban: (team: string) => `Banned by ${team}`,
      otherCandidate: (slot: string) => `Already candidate ${slot}`,
      banFull: (team: string) => `${team} already has all five bans`,
    },
    teamOurs: "us",
    teamTheirs: "the opponent",
    teamOursBan: "Our team",
    teamTheirsBan: "The opponent",
  },

  scene: {
    title: (lane: string) => `When the jungler joined the ${lane} lane`,
    meta: (window: string) => `Evidence game by combination · first ${window} · positions at the observed moments`,
    candidates: "Candidate to look at",
    back: {
      board: "Back to the ban-pick board",
      lanes: "Back to the lane compare",
    },
    firstInvolvement: "First involvement",
    currentScene: "Current scene",
    none: "No jungler involvement",
    keyEvents: (lane: string) => `${lane} key moments`,
    referenceCount: (team: string, own: number, reference: number) =>
      `${team}: ${own} ${own === 1 ? "game" : "games"} · reference ${reference}`,
    ownCount: (judged: number) => `Opponent ${judged} judgeable`,
    sourceOwn: "Opponent's game",
    sourceReference: "League reference",
    mapNote: "Only the positions recorded at this moment are shown; nothing is filled in between.",
    switchHint: "Choosing a scene changes the positions on the map.",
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
    pressureValue: (n: number, total: number) => `${n}\u00a0/\u00a0${total} games`,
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
    unitHead: (team: string) => `Jungler came / games judged · ${team}, this exact matchup`,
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
      `${reference ? "League reference · " : ""}${teams} · Game\u00a0${game} · ${patch} · ${status}`,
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
    referenceLine: (teams: string, patch: string) => `League reference · ${teams} · Patch\u00a0${patch}`,
    referenceNote: "Other teams' game. The opponent's own count stays at\u00a00.",
    gameFacts: (blue: string, red: string, game: number, patch: string, league: string) =>
      `${blue} (blue) vs ${red} (red) · Game\u00a0${game} · Patch\u00a0${patch} · ${league}`,
    verdict: {
      involved: (champion: string, clocks: string[]) =>
        clocks.length === 1
          ? `Opponent jungler (${champion}) came to the lane or fought there at\u00a0${clocks[0]}.`
          : `Opponent jungler (${champion}) came to the lane or fought there ${clocks.length} times: ${[...clocks.slice(0, -2), clocks.slice(-2).join(",\u00a0")].join(", ")}.`,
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
    position: (clock: string, index: number, total: number) => `${clock} · scene\u00a0${index}\u00a0/\u00a0${total}`,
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
      `${teams} · Patch\u00a0${patch} · Game\u00a0${game} · scene\u00a0${clock}`,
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
    sourcesTitle: "Screen scope and image sources",
    sourcesBody: (version: string) =>
      `Champion portraits and the map are Riot Games Data Dragon ${version} images; the rights belong to Riot Games. The teams, games and positions are virtual. These screens help prepare a draft from past games; they are not a replay and not a game analysis.`,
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
