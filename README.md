# Cloud9 Draft Prep

A pre-draft lane scouting tool for League of Legends coaches, built for the Cloud9 × JetBrains "Sky's The Limit" Hackathon 2026 (Category 2: Macro Scouting & Draft Management).

A Cloud9 coach picks the opponent and a patch range, compares the top, mid and bot lane matchups side by side, swaps the champions Cloud9 is considering, and opens the games with that exact matchup to see **when and how the opponent's jungler got involved in that lane in the first 10 minutes (8 on request)**. A draft memo keeps the conclusion tied to its evidence: the game, the game time and both champion sets.

> Cloud9 Draft Prep isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

**GRID data is not included in this repository.** It is licensed for the hackathon only. The app ships with virtual games (invented teams and leagues, real champion names) and can read derived records from a local folder you point it at; see [Use a local derived-data folder](#use-a-local-derived-data-folder).

![Lane scouting with the bot lane open on a 3:42 tower dive](docs/screenshots/01-initial-1440x900.png)

## Run it

Needs Node 22 or newer (developed on Node 24 and npm 11).

```sh
npm install
npm run dev        # http://localhost:5173
```

`npm run build` makes a static build in `dist/`; `npm run preview` serves it.

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with the local-data endpoint |
| `npm run build` / `npm run preview` | Type-check and build, then serve the build |
| `npm run typecheck` | TypeScript only |
| `npm test` | Unit tests (Vitest) |
| `npm run e2e:install` | Installs Chromium for Playwright **inside `node_modules`** (once) |
| `npm run test:e2e` | The end-to-end flow and the screen checks (row alignment, text size and contrast, no sideways scrolling; English and Korean at 1440, 1280 and 390 px); builds the app and serves it on port 4179 |
| `npm run screenshots` | Re-creates `docs/screenshots/` (English) and `docs/screenshots/ko/` (Korean) from the virtual data, at 1440×900, 1280×720 and 390×844 |
| `npm run demo:build -- <file.html>` | Builds the offline demo: one self-contained HTML file with the app and the virtual games (see [Offline demo](#offline-demo)) |
| `npm run demo:check -- <file.html>` | Scans a demo file: no source map, no outside address or network API, no local path, setting, secret or provider data |
| `npm run demo:verify` | Builds a demo in a temporary folder, scans it, opens it from the disk with the network blocked, and opens it inside `<iframe sandbox="allow-scripts">` served from localhost (add `-- --file <demo.html> [--shots <folder>]` to test an existing one and write Korean captures) |
| `npm run fixtures:export -- <folder>` | Writes the virtual games as JSON records into a folder |
| `npm run design:compare` | Builds the app and measures the three layouts on the virtual games; writes `docs/design-candidates/` |
| `npm run local:report` | With `DRAFT_PREP_DATA_DIR` set: prints matched / judgeable / involved counts for chosen opponents with the app's default candidates (counts only) |
| `npm run local:shots -- <folder>` | With `DRAFT_PREP_DATA_DIR` set: screenshots of the app on the local records, written to a folder **outside** the repository |

## What the screen shows

- **Three lanes side by side.** Top, mid and bot are three equal columns in a fixed order (top and mid 1v1, bot ADC + support 2v2). Each column shows the opponent's usual pick in that lane with its share of their games, the opponent's **jungler pressure** over all its games in the range next to the league's share, and both candidates, so all six can be compared without switching lanes. A one-sentence **edge line** says which candidate the gold lead favours and how much that is worth, or why it says nothing (fewer than five games, the same ADC in both).
- **Two candidates per lane.** Pick the champions Cloud9 is considering. In the bot lane one position is held fixed (ADC or support) and the other changes. Each candidate card says what its count counts, for example "**1 / 3** games · their jungler came" over "Harbor Hawks games with this exact matchup", and "View games" (or the lane's head) opens that lane's scenes below. The rows of the three columns line up: usual pick, pressure, candidate A, candidate B, gold lead, edge line.
- **Gold lead, a control group.** Under the two cards, a dashed block shows the **gold lead at 10:00** from games by *any* team with that champion pair. That is a different population from the opponent's own games above it, and the block says so ("N games by any team · Harbor League"). When both bot candidates have the same ADC, the block is **one shared ADC row** ("one number for both candidates"), not one number per support. The edge line only compares two leads that come from the same game set, so a lead from the league is never set against one from all leagues.
- **Folded details.** The 95% intervals (pressure and gold lead) and the 15:00 values are behind one switch under the columns ("Show intervals and 15:00"), for every lane at once.
- **Match scene.** A simple vector map with the positions that were observed, an event timeline, and play / step / pick controls for the scenes. When a moment has no position the timeline still opens and says so. Two times are on this screen and mean different things: the game list says when the jungler **first got involved** in that game ("Jungler first involved 3:42"), and the badge on the map says which **scene** is open ("Scene 4:18").
- **Draft memo.** Stores the opponent, lane, both champion sets, the evidence game (with its source: the opponent's own game or a League reference), the patch range, the jungler window and the scene time. Reopening a memo restores all of them, even after the candidates, range or window were changed, and never edits the saved memo.

Positions are drawn for the players named in an event; the others who were observed are dimmed. Some providers track movement only from a given game-clock second on (GRID: about 2:00). Before that second the timeline shows a hatched "no tracked movement" band, a scene inside it is tagged "Single snapshot", and a lane with no event says so on the map instead of drawing nothing. A record can state the second itself with `earlyCoverage.positionsFromSeconds`; without it the app assumes 120 for provider `grid` and 0 for everything else (`src/logic/positions.ts`).

Everything is operable from the keyboard. On narrow screens the lane columns stack, then the evidence and the memo follow. The layout was chosen from three real candidates; the comparison, its numbers and its limits are in [`docs/design-candidates/`](docs/design-candidates/README.md), and the other two stay reachable with `?layout=a` and `?layout=b`. The UI is English; a Korean locale is available from the button in the header (all strings live in `src/i18n/`).

## How the numbers work

- The unit is a **finished, valid game**. `2 / 3` means the opponent's jungler came to that lane or fought there in 2 of the 3 matching games whose early game can be judged. When the matched and judgeable counts differ, both are shown (for example `1 / 2` and "2 of 3 matched games judgeable").
- **Exact matchup:** the same champions in the same positions on both sides (all four positions for the bot lane). Only the selected opponent's own games count.
- **Jungler window.** The counts above and the pressure below are taken inside a window of game clock that the coach picks in the header: the first **10 minutes** (default) or the first 8. A window is the closed interval 0:00 to its end: an event exactly at 10:00 (or 8:00) counts, one a second later does not. Switching it refreshes the lane cards, the candidate counts, the game list and the scenes. The gold lead is **not** part of it: it is read at 10:00 and 15:00 of game clock whatever the window is.
- **Jungler involved:** a combat event (kill, fight, dive or gank, where a gank is a visit by the jungler) in that lane, inside the window, with the opponent's jungler among the participants. Several events in one game count once. A visit by the opponent's jungler is shown as "Opponent jungler arrives" (a visit by the candidate side's jungler is on the timeline as "Candidate-side jungler arrives" and is not counted); a derived fight and the kills of the same lane and second are shown as one row.
- **Jungler pressure** (lane card): the same test over all of the opponent's games in the patch range in which that lane is confirmed and can be judged, as `n / N games` with a Wilson 95% interval, next to the same share over every team of the opponent's league in that range. A tag says "above league" or "below league" only when the league's share lies outside the interval; otherwise "in line with league" (the gap may be noise). It does not depend on the candidate. Below five games it is marked "few games", and so is an exact-matchup `n / m` that stands on fewer than five judgeable games.
- **Usual pick** (candidate panel): the opponent's most played set in that lane over the range, as `X of N games`, and who it is tied with or who comes next. It is usually a plurality, not a majority, and the panel says so.
- **Gold lead** (control-group block under the cards): the mean lead at 10:00 of the candidate over the opponent's usual pick in that lane (ADC against ADC in the bot lane, because four-champion matches are too rare), from the records' `laneLeads`, turned to the candidate's side. The pool is the games with exactly that pair of champions (any team, either side) in the opponent's league and the patch range; with fewer than five games it widens to all leagues and the card says "all leagues". The block shows the mean and the number of games; the 95% t interval and the 15:00 value open with the details switch. A pool of fewer than five games is muted with a "few games" note. Two candidates' leads are compared in the edge line only when both come from the same pool and each stands on five games or more. Records without `laneLeads` leave the block out.
- **No fight recorded** and **not enough early data** are different states. A game is *not judgeable* when its early data stops before the end of the window and shows no fight (an observation gap, not a "no"), or when its lane assignment is unclear or a lane swap was seen. The same game can be judgeable in the 8-minute window and not in the 10-minute one. Those games stay in the "matched" number but out of the fraction.
- **League reference.** If the opponent has no game with the exact matchup, the app looks for other teams' games from the same league (same patch range, same exact matchup) and labels them "League reference" with the two real teams and the patch. The opponent's own count stays at 0. If the league has none either, the screen says so.

## Use a local derived-data folder

The app reads **derived** game records (see the schema below), never raw provider files. Keep the folder outside this repository. Set `DRAFT_PREP_DATA_DIR` before starting the dev or preview server:

```powershell
# PowerShell
$env:DRAFT_PREP_DATA_DIR = "D:\Users\you\Desktop\cloud9\lol-derived"
npm run dev
```

```sh
# bash
DRAFT_PREP_DATA_DIR=/path/to/lol-derived npm run dev
```

You can also put the line in an untracked `.env` file (see `.env.example`). When the variable is unset, the app uses the virtual fixtures.

- The folder holds `.json` files (subfolders are read too). A file is either one game record or an array of records.
- Records are validated against [`schema/game-record.schema.json`](schema/game-record.schema.json) when the server reads them. Invalid records and repeated game ids are skipped; the header shows how many, and the server console says why.
- The folder is read on every request, so a re-exported file shows up after a page reload.
- The server exposes `GET /api/source` and `GET /api/games`; a static build without that server falls back to the fixtures.
- To see what a folder looks like, run `npm run fixtures:export -- <folder>` and point the variable at it.

What the screen does with a real, many-team data set:

- The coach's own team (a name starting with "Cloud9", see `OWN_TEAM_NAME` in `src/logic/teams.ts`) is not offered as an opponent. The first opponent is the team the own team met most often, else the team with the most games.
- The opponent picker is grouped by league, the own team's league first. A team is its id: a renamed team shows its newest name, and its games keep the name they were played under.
- Patch numbers are compared as numbers (15.9 comes before 15.10, 15.x before 16.x). The default range is every patch of the newest season in the data (16.x for the 2025-2026 records); change it in the header.
- Starting candidates are the champions that most often faced the opponent's usual pick in the range, filled up with the most played champions of the range (never the opponent's own pick). They follow the range and the opponent until the coach edits that lane.
- Many games have no event at all in a lane (early kills are rare). Those games count as "no fight recorded" and the map says that there is nothing to draw.

`npm run local:report` and `npm run local:shots` print or draw numbers from the local records. Their output stays on your machine: `local:shots` refuses to write inside this repository.

Derived data must not be committed. `.gitignore` keeps `*.jsonl`, `*.zst`, `/data/`, `/derived/`, `/local-data/` and `.env` files out of the repository.

### The game record

Defined twice, kept in step by tests: TypeScript types in [`src/model/game-record.ts`](src/model/game-record.ts) and a JSON Schema (draft 2020-12) in [`schema/game-record.schema.json`](schema/game-record.schema.json) that a Python pipeline can validate against. [`schema/examples/virtual-game.example.json`](schema/examples/virtual-game.example.json) is a small invented record.

One record is one game: game id and source ids, league, patch, game number in the series, both teams with their sides and champions by position, lane-assignment status per lane, the early-data coverage window (with an optional second from which movement is tracked), an optional `laneLeads` object (10:00 and 15:00 gold and level lead per lane, blue minus red, integers, null for lanes that are not confirmed), and the early events (game clock, lane and zone, participants by side and position, event type, and either observed positions or an explicit "no position").

## Project layout

```
src/model/      game record types
src/logic/      pure, unit-tested functions: matching, league reference, judging, counts, candidates, scenes
.junie/         working rules for JetBrains Junie in this project
src/data/       data sources (fixtures and local), schema validation, the virtual games
src/state/      reducer and derived view
src/memo/       memo model and browser storage
src/components/ React components
src/i18n/       all UI strings (en, ko)
server/         local-data endpoint for the dev and preview servers
schema/         JSON Schema and an example record
e2e/            Playwright flow, screen checks, the offline-demo test and the screenshot script
scripts/        local reports, the offline demo's build, scan and verification
```

## Offline demo

`npm run demo:build -- <file.html>` writes **one HTML file** that holds the app and the virtual games. Double-click it: it opens from the disk (`file://`) in a browser with no server, no install and no network. It uses the same code as the app, with three differences: it never asks a server for local data, it keeps memos and the language choice under names of their own (`cloud9-draft-prep.demo.memos.v1`, `cloud9-draft-prep.demo.locale`) so it never reads or changes what the app itself saved, and the footer says it is the offline demo.

`npm run demo:check -- <file.html>` scans the file (no source map, no tag that loads anything, no absolute address except XML names and React's error-help text, no `fetch` or other network API, no local path, setting or secret, no provider data) and `npm run demo:verify` also opens it from the disk with every network request blocked and walks the main flow: candidates, 8 / 10 minutes, League reference, timeline, saving and reopening a memo, Korean, reload, and that a saved value under the app's usual keys is left exactly as it was.

**Restricted frames.** "Save memo" is a plain button, not a form submission. A frame with `sandbox="allow-scripts"` and no `allow-forms` refuses to submit any form (the browser logs "Blocked form submission …" and the handler never runs), and without `allow-same-origin` it has no browser storage either. In such a frame the demo still saves the memo in the screen's memory and reopens it, shows a standing warning in English and Korean that browser storage is blocked and that a reload or closing the page loses the memos, and says the same in the line under the save button. `npm run demo:verify` opens the demo in exactly that frame, saves and reopens a memo (window 10 → 8 minutes → reopen restores 10 minutes, the League reference game and the 4:18 scene), reloads to show the memos are gone and the warning is still there, and checks that nothing but the two local documents was requested. With `allow-same-origin` (or from a file) the memo is stored as before and survives a reload.

## Screenshots

Virtual data only. English captures are in [`docs/screenshots/`](docs/screenshots/) and Korean ones in [`docs/screenshots/ko/`](docs/screenshots/ko/), each at 1440×900, 1280×720 and 390×844: the initial view, the League reference state, a timeline scene, a saved memo, a scene without positions, and the folded details open. The demo memo in the captures is typed by the screenshot script and names the jungler that the League reference game on screen shows; it is never written over a coach's own memos.

## Built with JetBrains Junie

Junie CLI wrote an independent test file for the jungler window ([`src/logic/window.junie.test.ts`](src/logic/window.junie.test.ts)) and did a
read-only review of the metric logic whose nine findings were fixed and pinned with tests ([`src/logic/review-fixes.test.ts`](src/logic/review-fixes.test.ts)).
It worked on a copy of the pure logic and the virtual games only. What it was told, what it did, what it found, what was fixed and what the
records do and do not prove are in [`docs/junie-usage.md`](docs/junie-usage.md); the standing rules for Junie in this project are in [`.junie/guidelines.md`](.junie/guidelines.md).

## License

[MIT](LICENSE). Champion names are used to describe the game and belong to Riot Games; the app uses no Riot image assets.
