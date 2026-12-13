# Working rules for Junie in Cloud9 Draft Prep

Cloud9 Draft Prep is a pre-draft lane scouting screen for League of Legends coaches (Cloud9 x JetBrains "Sky's The Limit" hackathon,
Category 2). React, TypeScript and Vite; Vitest for logic; Playwright for one end-to-end flow.

## Data rules (hard limits)

- This repository contains **virtual data only**: invented teams and leagues, real champion names. Do not add, request or look for any other data.
- Provider data (GRID) and anything derived from it never belongs here, in a prompt, or in a screenshot that is committed.
  The app can read a local folder named by `DRAFT_PREP_DATA_DIR`; that folder lives outside the repository and is not for Junie.
  If a task seems to need it, stop and say so.
- Work inside this repository. Do not read, list or write paths outside it, and do not follow `..`.
- Do not call MCP tools. Use the built-in file tools and the terminal, for this folder only.
- No push, no remote, no pull request, no deploy, no publishing of any kind.

## Commands

- `npm test` runs the unit tests, `npm run typecheck` the types, `npm run build` type-checks and builds.
- `npm run test:e2e` runs the end-to-end flow (needs `npm run e2e:install` once).
- Imports of local files end in `.ts` in `src/logic`, `src/model`, `src/data`, `src/memo` and `src/state` so Node scripts can reuse them.

## How the numbers work (do not change without a decision)

- A jungler window is the closed interval [0, W] of game clock, W = 600 s (default) or 480 s. An event exactly at W counts.
- A lane of a game is judged for one side's jungler: `involved` (a `kill`, `fight`, `dive` or `gank` in that lane inside the window with that
  jungler among the participants), `no_fight` (none, and the early data covers the whole window), or `insufficient` (the lane is not confirmed,
  or the early data stops before the window ends). `insufficient` is an observation gap, never a "no".
- Jungler pressure = involved / (involved + no_fight) over a team's games, next to the same share for the league.
- The gold lead (`laneLeads`) is a snapshot at 10:00 and 15:00 of game clock and does not depend on the window.
- One sample threshold: fewer than five games is shown muted and marked "few games" (`MIN_SAMPLE_GAMES`).

## Tests

- Describe behaviour in plain English in `it(...)` titles; one behaviour per test; no snapshots.
- Build small synthetic `GameRecord` objects in the test, or use `src/data/fixtures/games.ts`.
- Do not weaken a test to make it pass. If the code looks wrong, leave the test failing and report it.
- Tests that Junie writes are named `*.junie.test.ts` and start with a comment that says so.
