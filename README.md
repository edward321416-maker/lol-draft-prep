# Cloud9 Draft Prep

A pre-draft lane scouting tool for League of Legends coaches, built for the Cloud9 × JetBrains "Sky's The Limit" Hackathon 2026 (Category 2: Macro Scouting & Draft Management).

A Cloud9 coach picks the opponent and a patch range, compares the top, mid and bot lane matchups side by side, swaps the champions Cloud9 is considering, carries a lane to a **ban-pick board** where the candidates can be previewed, confirmed and undone, and opens the games with that exact matchup to see **when and how the opponent's jungler got involved in that lane in the first 10 minutes (8 on request)**. A draft memo keeps the conclusion tied to its evidence: the game, its source, the scene time and both champion sets. Champions are shown with their Riot Data Dragon portrait and name (Korean or English).

> Cloud9 Draft Prep isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
>
> Cloud9 Draft Prep was created under Riot Games' "Legal Jibber Jabber" policy using assets owned by Riot Games. Riot Games does not endorse or sponsor this project.

**GRID data is not included in this repository.** It is licensed for the hackathon only. The app ships with virtual games (invented teams and leagues, real champion names) and can read derived records from a local folder you point it at; see [Use a local derived-data folder](#use-a-local-derived-data-folder).

| Lane compare (where the app opens) | Ban-pick board | Match Scene |
| --- | --- | --- |
| ![Lane compare](docs/screenshots/ko/01-lane-compare-1440x900.png) | ![Ban-pick board](docs/screenshots/ko/02-ban-pick-board-1440x900.png) | ![Match Scene](docs/screenshots/ko/03-match-scene-1440x900.png) |

Korean captures of the virtual games at 1440×900; English ones and the 1280, 820 and 390 widths are in [`docs/screenshots/`](docs/screenshots/).

## Run it

Needs Node 22 or newer (developed on Node 24 and npm 11). Uses the bundled virtual games by default (`DRAFT_PREP_DATA_DIR` unset).

```sh
npm install
npm run dev        # http://localhost:5173
```

Normal build and test workflow:

```sh
npm run typecheck   # TypeScript check
npm test            # Unit tests (Vitest)
npm run build       # Type-check and static build in dist/ (ships LICENSE, THIRD-PARTY-NOTICES.txt and RIOT-NOTICE.txt)
npm run preview     # Serve dist/ at http://localhost:4173
npm run e2e:install # Download Playwright Chromium into node_modules (once; required before test:e2e and demo:verify)
npm run test:e2e    # Browser end-to-end suite against the virtual games
npm run demo:verify # Build, scan and verify the offline standalone HTML (BO5/BO3 Fearless + synthetic clock video tests; requires e2e:install first)
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with the local-data endpoint |
| `npm run build` / `npm run preview` | Type-check and build, then serve the build |
| `npm run typecheck` | TypeScript only |
| `npm test` | Unit tests (Vitest) |
| `npm run e2e:install` | Installs Chromium for Playwright **inside `node_modules`** (once) |
| `npm run test:e2e` | The end-to-end flows (English and Korean), the screen checks (row alignment, text size and contrast, no sideways scrolling, the board's layout; at 1440, 1280, 820 and 390 px), the layout check (nine widths from 1440 to 360 px, English and Korean: no number alone on a line, nothing outside its box, cut off or overlapping, no sideways scrolling; what must be on the first screen of each of the three screens at 1440×900 and 1280×720; touch sizes on a phone) the memo check (one save is one memo), the pro-order practice (all four side × draft-order combinations through twenty turns, refusals, undo, lanes, the matchups opened in the scene) and the scene (the map, the rail, the moment and the timeline changing together at the recorded positions, the first involvement and its distance, skipped and unrecorded scenes, zoom, playback); builds the app and serves it on port 4179 |
| `npm run test:browsers` | The same end-to-end suite in the browsers installed on the machine (Microsoft Edge and Google Chrome stable, nothing is downloaded) |
| `npm run screenshots` | Re-creates `docs/screenshots/` (English) and `docs/screenshots/ko/` (Korean) from the virtual data: the three screens at 1440×900, 1280×720, 820×1000 and 390×844 |
| `npm run champions:verify -- <folder>` | Checks the champion catalog against a Data Dragon folder holding `ko_KR-champion.json` and `en_US-champion.json` (names, ids, numeric keys, no duplicates) and the portrait files (173 PNGs of 128×128, none the same as another); add `--table` for the whole table. The app keeps only identifiers and localized names from the JSON |
| `npm run demo:build -- <file.html>` | Builds the offline demo: one self-contained HTML file with the app and the virtual games (see [Offline demo](#offline-demo)) |
| `npm run demo:check -- <file.html>` | Scans a demo file: no source map, no outside address or network API, no local path, setting, secret or provider data |
| `npm run demo:verify` | Requires `npm run e2e:install` first; builds a demo in a temporary folder, scans it, and runs the offline browser suite (disk `file://`, restricted `<iframe sandbox="allow-scripts">`, BO5/BO3 hard Fearless series, and the bundled synthetic-clock recording test with zero skips; add `-- --file <demo.html> [--shots <folder>]` to test an existing file) |
| `npm run fixtures:export -- <folder>` | Writes the virtual games as JSON records into a folder |
| `npm run local:report` | With `DRAFT_PREP_DATA_DIR` set: prints matched / judgeable / involved counts for chosen opponents with the app's default candidates (counts only) |
| `npm run local:shots -- <folder>` | With `DRAFT_PREP_DATA_DIR` set: screenshots of the app on the local records, written to a folder **outside** the repository |

## What the screens show

The app has three screens, reached from the tabs under the header and from buttons that carry the lane and its two candidates along. Everything the coach chose (opponent, patches, 8 or 10 minutes, candidates, picks, bans, the chooser's filter, the opened game and scene) is kept while moving between them.

### Lane compare (where the app opens)

- **Three lanes side by side.** Top, mid and bot are three equal columns in a fixed order (top and mid 1v1, bot ADC + support 2v2). Each column shows the opponent's usual pick in that lane with its portrait and its share of their games, the opponent's **jungler pressure** over all its games in the range as a bar next to the league's share, and both candidates as an **A | B pair**, so all six can be compared without switching lanes. A one-sentence **edge line** says which candidate the gold lead favours and how much that is worth, or why it says nothing (fewer than five games, the same ADC in both, two different game sets).
- **Two candidates per lane.** Pick the champions Cloud9 is considering. In the bot lane one position is held fixed (ADC or support) and the other changes. A and B are two columns of one row: the portrait, the picker and the count "**1 / 3** games" side by side, so the numbers of the two candidates, and of the same candidate in the three lanes, are at one height. What the count counts is written once per lane, above the pair ("Jungler came / games judged · Harbor Hawks, this exact matchup"), and a screen reader still hears it on each card. The rows of the three columns line up: name with the way into the board and the scene, usual pick, pressure, hold or caption with that line, the A | B pair, gold lead, edge line.
- **Gold lead, a control group.** Under the two cards, a dashed block shows the **gold lead at 10:00** from games by *any* team with that champion pair. That is a different population from the opponent's own games above it, and the block says so ("N games by any team · Harbor League"). When both bot candidates have the same ADC, the block is **one shared ADC row**, not one number per support. The edge line only compares two leads that come from the same game set, so a lead from the league is never set against one from all leagues.
- **Folded details.** The 95% intervals (pressure and gold lead) and the 15:00 values are behind one switch under the columns, for every lane at once.
- **Buttons beside the lane name.** "Review Bot draft" (a quiet tonal button; the strong teal one is kept for the decision of a screen) opens the board on that lane's slot; "Bot scenes" opens the match scene of that lane. On a 1280×720 screen, in English and in Korean, the names and numbers of both candidates of all three lanes and both buttons of each lane are on the first screen, and the gold lead block starts there too (a test measures it).

### Ban-pick board

The board works in two ways, switched by two cards at the top-left of the board (the free review is the default; each keeps its own record while the coach moves between them and between screens): the **free review** below, and the **pro-order practice** (see the next section).

#### Free review

- **Two teams and the slot under review.** Our five picks and five bans on the left, the opponent's on the right, and in the middle the slot under review: the lane's two candidates with the same counts as the lane compare, a **preview**, and the evidence summary. The opponent's side is its usual picks, the very baseline the lane compare measures against (plus its usual jungler), so the two screens always agree on who the candidates play against.
- **Preview is not a pick.** Switching between candidate A and B, or putting another champion into a candidate, only changes the preview (amber: "Previewing", "Reviewing"). A pick changes only when **Confirm** — the one strong button of the screen — is pressed (green: "Confirmed"); **Undo** next to it takes the last change to picks or bans back, one at a time, and a confirmed pick can be released from its row. A refusal is coral and says why, under the Confirm button and on the champion's tile. The two team panels stay in view while the coach scrolls the tiles, and the chooser (mode, search, position, tiles) follows the Confirm bar, so the first screen of a 1280×720 laptop holds the decision and the search.
- **Choose by position and name.** The position tabs are the slots (top, jungle, mid, ADC, support); choosing one selects that lane and, in the bot lane, makes the other position the held one (or the champion already confirmed for it). The search matches English and Korean names. A click puts the champion into the active candidate, or bans it for us or for them, depending on the chooser's mode.
- **No duplicates, and the reason is shown.** A champion cannot be picked twice, banned twice, or banned and picked: the opponent's picks, our picks in another slot, bans of either team, and the other candidate are refused, and a team's sixth ban is refused. Such champions are hidden until "Also show champions that cannot be chosen" is ticked; then each carries its reason, and a candidate that is banned or taken says so next to a Confirm button that will not confirm it.
- **Picks and bans stay only while the page is open** and a new opponent starts a new draft. Pro practice has its own per-opponent history.


#### Pro-order practice (twenty turns per game)

- **Single game, BO3 or BO5.** After all twenty turns, choose Next game to seal the lineup. Under [Riot’s hard Fearless rules](https://lolesports.com/en-US/news/fst-2025-primer), both teams’ previous picks are unavailable to pick or ban. Each game restores ordinary bans. With 173 champions the five starting pools are 173, 163, 153, 143 and 133. Game tabs reopen read-only lineups and exact matchups. Change opponents and return to resume each practice. Reloading clears these sessions. All games can be played without assigning winners.

- **The order.** Twenty turns, one at a time: first bans F S F S F S, first picks F S S F F S, second bans S F S F, second picks S F F S, where F is the team that picks first and S the team that picks second. Each team bans five and picks five; the first-pick team makes overall picks 1, 4, 5, 8 and 9 and the other team 2, 3, 6, 7 and 10 (`src/logic/proDraft.ts`, covered by `proDraft.test.ts`).
- **Side and draft order are two settings.** For Cloud9: Blue or Red, and First pick or Second pick, in any of the four combinations (a blue team can pick second). The side colours the two panels (the blue team's on the left) and the rows of the strip; the draft order decides who acts in every turn. Changing the side keeps everything played; changing the draft order under played turns asks first and starts over, because who acts in each turn would change.
- **See where you are.** A strip of the twenty turns in four phases, a row for each side, each turn a cell that shows its champion once played (a ban is a struck portrait) and the turn to play in amber; a team acting twice in a row has its cells joined by an underline and the banner says "Harbor Hawks picks 2 times in a row: this is 1 of 2". Under it, whose turn it is, which ban or pick of the draft it is, and who acts next. No timer.
- **One turn at a time.** Search a champion (English or Korean), preview it, confirm it; a preview plays nothing, only the one strong confirm button does. The entire 173-champion practice roster is listed; the position tabs are only a search filter (they narrow the list by the position the games show, and any champion can still be picked for any turn); a champion that the games play in more than one position is marked Flex (the virtual games have none).
- **What cannot be done, and why.** A champion used before, by either team, is refused with who used it and in which turn; a turn that is not next (a click on a later or an earlier cell) says which one is; a lane position that another pick of the team already holds is refused with who holds it; nothing is accepted after the twentieth turn. Undo takes the last turn back, one at a time, also after the end. Start over asks first.
- **A pick's number is not its lane.** The panel lists each team's picks in the order they were made ("Pick 4") and the lane of each is assigned apart from it (at the pick, or later from a list in the panel; "Not assigned" is allowed, a lane can be held by one pick per team). The panel never lays the five lanes out as if they were the order of choosing.
- **All 20 turns fit the same workflow.** At 1280×720 and 1440×900 the acting team, current turn, preview, confirm button, lane controls, search, filters and first row of portraits and names appear together. `practiceFirstScreen` in `e2e/support.ts` plays every turn by searching for a champion. It checks the controls and first row before and after previewing, and fails if the page scrolls or the first row shifts. The offline demo runs the same check with the browser scrollbar visible.
- **From the draft to the games.** For each lane the finished (or half-finished) draft lists the champions the two teams put there and what the games say about exactly that matchup: the opponent's own games, a League reference (other teams' games, the opponent's own count 0), or "no game has exactly this matchup (opponent 0 · league reference 0)"; a lane that is not full on both teams says what it waits for and is not opened. "Open the scene" opens the match scene on those games, labelled "Pro-order practice matchup"; the opponent's usual pick is not used, and "back" returns to the practice as it was left. The practice starts empty and never takes over the free review's picks and bans.
- **Manual practice.** The coach enters both teams’ decisions without a timer. The virtual fixtures supply evidence only for matchups and positions they actually contain.
- **Order verification.** The coordinating agent browny checked [Riot’s 2026 First Selection announcement](https://lolesports.com/en-GB/news/season-start-2026-lol-esports) for the separate choices of side and draft order, [the 2018 LCS/LACS rules, pages 37–38](https://esports-assets.s3.amazonaws.com/production/files/rules/2018_LCS_LACS_Rules.pdf#page=37) for the snake order only, and [2026 LCS Summer, Cloud9 vs FlyQuest, game 1](https://leaguerecords.com/championships/lcs/2026-summer/15/1) for the pick numbers. Browny compared all 20 turns on screen with red picking first. The offline demo uses virtual games and bundled assets.

### Match Scene

- **Local recording.** Check the evidence game and game number, then choose Link match video and a local MP4 or WebM the browser can decode. Pause on a legible game clock and enter it as minutes and seconds. Sync clocks sets the offset for the first involvement, its ten-second lead-in and recorded events. Resync after edits or pauses. The video opens first while linked. Position map shows the selected recorded observation, which is also the time saved with memos. The coach identifies the file. It stays in the current tab and must be selected again after reload. A `.rofl` replay requires a separate screen recording.

- **The evidence game of the open lane and candidate**, with its source in the title, the numbers and the memo: **Opponent's game** (the opponent's own games, counted) or **League reference** (another team's game from the opponent's league with the same champions, used when the opponent has 0 games of its own; the opponent's count stays 0 and the reference count is shown beside it). Two times are on this screen and mean different things: the **first involvement** ("Jungler first involved 3:42") belongs to the game, and the badge on the map says which **scene** is open ("Current scene 4:18").
- **With no linked recording, the map comes first.** It is the Summoner's Rift minimap with a portrait at each position recorded at the open moment, and nothing else: a player the data did not place is listed as not recorded, and nothing is drawn between two moments. Our candidates are circles and the opponent's champions rounded squares, each with its position on a badge and a star on the jungler being judged, so no team or role is told apart by colour alone; names show when the map is wide enough. Portraits that would cover each other are fanned apart a little, with a dot and a line left at the recorded point. The map is as large as the screen's height allows; **zoom** looks at the people of the moment (2.4×) without moving anyone: the recorded coordinates are the same, a player outside the view stays in the list, and the zoom follows the scene.
- **The moment, in words, beside it.** The clock of the open scene, **how far it is from the jungler's first involvement** ("▸ 36 s after the first involvement", "● At the first involvement", "◂ 17 s before…"; every scene of the list says the same), what happened and where, and the list of everyone on the map (our candidates, then the opponent; the judged jungler starred; players recorded but not in the event dashed; a player the data did not place dotted). Pointing at a name, with the mouse or the keyboard, draws that player larger on the map; a press keeps it. The list is also the way to every player when portraits overlap.
- **First involvement and observations.** "★ First involvement 3:42" goes to that scene; "Previous observation" and "Next observation" go to the nearest scene with recorded positions (a scene without positions stays in the list and can be opened, stepping skips it); the slider steps one scene with the arrows. When the game has no first involvement the card says why (the jungler did not take part, or the game cannot be judged for the lane) and the jump is off; a lane with one scene says so.
- **A rail whose spacing is the game clock.** Under the map, the scenes are stops on a rail drawn to scale: a scene 17 seconds later is drawn 17 seconds later, not one step further. Only the stretch of the window that has scenes is drawn, and the one-line note says which ("Only 2:45–4:30 of 10:00 is drawn. The gaps are to scale."); the first involvement is a starred stop and the time before the feed tracks movement is a hatched band. Nothing plays by itself; Play steps one scene at a time (it is not real time) and stops when anything else is chosen, when the window or the game changes, or when the screen is left.
- **Match Scene on a laptop.** At 1280×720 and 1440×900 the map, time rail, controls, current scene card and all four observations in the Lulu example fit in the first view in English and Korean. Stepping from 3:25 to the 3:42 dive and 4:18 fight keeps focus on the control used. For longer lists beside the map, the list scrolls internally to show the selected row. On phones the list expands with the page. `e2e/long-list.spec.ts` uses an eleven-observation virtual game on port 4180. The tests check viewport bounds, clipping by ancestors and whether another element covers the row.
- **Draft memo.** Stores the opponent, lane, both champion sets, the evidence game (with its source), the patch range, the jungler window and the scene time. Reopening a memo restores all of them, even after the candidates, range or window were changed, and never edits the saved memo. The board's picks and bans are not part of a memo.

Positions are drawn for the players named in an event; the others who were observed are dimmed. Some providers track movement only from a given game-clock second on (GRID: about 2:00). Before that second the timeline shows a hatched "no tracked movement" band, a scene inside it is tagged "Single snapshot", and a lane with no event says so on the map instead of drawing nothing. A record can state the second itself with `earlyCoverage.positionsFromSeconds`; without it the app assumes 120 for provider `grid` and 0 for everything else (`src/logic/positions.ts`).

### Portraits, names and the dark theme

Champions are drawn with their Riot Games **Data Dragon 16.20.1** portrait and name (`src/champions/`, `src/assets/ddragon/`); the Korean UI uses the Korean names. The catalog holds all 173 champions, each with its Data Dragon id, numeric key and English and Korean name, and every one of them has a portrait file (34 appear in the virtual games); `npm run champions:verify` checks the catalog and the files against the Data Dragon lists. A champion whose image fails to load, or a future champion that has no file, is drawn as its first letters and keeps its name and role in text. Records carry display names, so a champion is found by that exact name, then by its Data Dragon id, or by its numeric key. The image rights belong to Riot Games and are not covered by the MIT licence; the screens carry the image source, the rights note and the Riot notice in the footer.

One bar holds the brand, the three screens, the data label and the language; one toolbar holds what the screen asks and the three conditions. Colour means one thing each: cyan is ours and what is selected, coral is the opponent and what is refused, lavender a League reference, amber a preview or a caution, green a confirmed pick; surfaces step up in four levels (page, panel, control, selected) and every selectable thing is selected the same way (cyan edge and tint, or a filled chip). On a phone the controls are at least 40px tall and the actions that decide 44px.

Everything is operable from the keyboard, and each screen change puts the focus on its heading and the page at its top (a page left scrolled by the screen before would cut the first screen of the next). Text is never below 12px and never below 4.5:1 contrast (a test measures it in English and Korean at 1440, 1280, 820 and 390 px). A count never stands alone on a line: a number is held to the word before it (a no-break space), and a test reads every line of every screen in both languages at nine widths between 1440 and 360 px. At 1440 and 1280 the board shows both teams and the centre at once; at 820 the centre comes first and the teams sit side by side under it; at 390 everything is one column. The language switch in the header changes between English and Korean.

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
$env:DRAFT_PREP_DATA_DIR = "D:\path\to\lol-derived"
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
- The server exposes `GET /api/source` (the kind, the counts and what the games cover: leagues, teams and the patch range) and `GET /api/games`; a plain static build without that server uses the fixtures quietly. When the server does answer but with an error (for example a data folder that is missing or unreadable), or the static real-data site cannot read its own `api/source.json`, the app still shows the fixtures but says so: a notice under the header and one warning in the browser console (the console line may name the folder; the screen does not). To publish a static site on real data, see "Build a static real-data site" below.
- When every record says it comes from GRID (`source.provider` is `grid`; the endpoint passes it on as `provider`) the header reads "GRID data · N games" and the footer says the teams, games and positions come from GRID esports data provided to Cloud9 x JetBrains hackathon participants, with what they cover (leagues and patch range; the records carry no split) and that the raw GRID files are not published. Records from any other provider, or from several, read "Local data · N games" and the footer says the games are read from a local data folder and that the provider is not stated. With the virtual games both say the data is virtual.
- To see what a folder looks like, run `npm run fixtures:export -- <folder>` and point the variable at it.

What the screen does with a real, many-team data set:

- The coach's own team (a name starting with "Cloud9", see `OWN_TEAM_NAME` in `src/logic/teams.ts`) is not offered as an opponent. The first opponent is the team the own team met most often, else the team with the most games.
- The opponent picker is grouped by league, the own team's league first. A team is its id: a renamed team shows its newest name, and its games keep the name they were played under.
- Patch numbers are compared as numbers (15.9 comes before 15.10, 15.x before 16.x). The default range is every patch of the newest season in the data (16.x for the 2025-2026 records); change it in the header.
- Starting candidates are the champions that most often faced the opponent's usual pick in the range, filled up with the most played champions of the range (never the opponent's own pick). They follow the range and the opponent until the coach edits that lane.
- Many games have no event at all in a lane (early kills are rare). Those games count as "no fight recorded" and the map says that there is nothing to draw.

`npm run local:report` and `npm run local:shots` print or draw numbers from the local records. Their output stays on your machine: `local:shots` refuses to write inside this repository.

Derived data, local recordings and generated outputs must not be committed. `.gitignore` keeps `*.jsonl`, `*.zst`, real-data folders (`/data/`, `/derived/`, `/local-data/`, `/lol-derived/`, `/app-data/`), the static site output (`/site-dist/`), `.env` files, local video/replay files (except the synthetic test fixture `e2e/fixtures/synthetic-clock.webm`) and generated standalone `.html` files out of the repository.

### The game record

Defined twice, kept in step by tests: TypeScript types in [`src/model/game-record.ts`](src/model/game-record.ts) and a JSON Schema (draft 2020-12) in [`schema/game-record.schema.json`](schema/game-record.schema.json) that a Python pipeline can validate against. [`schema/examples/virtual-game.example.json`](schema/examples/virtual-game.example.json) is a small invented record.

One record is one game: game id and source ids, league, patch, game number in the series, both teams with their sides and champions by position, lane-assignment status per lane, the early-data coverage window (with an optional second from which movement is tracked), an optional `laneLeads` object (10:00 and 15:00 gold and level lead per lane, blue minus red, integers, null for lanes that are not confirmed), and the early events (game clock, lane and zone, participants by side and position, event type, and either observed positions or an explicit "no position").

## Build a static real-data site

```sh
DRAFT_PREP_DATA_DIR=/path/to/lol-derived/app-data npm run build:site
npm run serve:site                      # preview at http://127.0.0.1:4190/lol-draft-prep/
```

`npm run build:site` turns the derived records into a site any static host can serve (for example GitHub Pages under `/<repository>/`). `DRAFT_PREP_DATA_DIR` is required: the site is built from your records, never from the virtual games, and a `.env` file is not read. The script reads the folder with the app's own loader (the same schema validation as the dev server) and stops when no record is valid, or when any record had to be left out (`--allow-skipped` builds anyway). It then runs the production build with the data as two plain files, `api/source.json` and `api/games.json`, in place of the dev-server endpoints, and checks that the output holds only the app, those two files and the three notice files (`LICENSE`, `THIRD-PARTY-NOTICES.txt`, `RIOT-NOTICE.txt`). `RIOT-NOTICE.txt` of such a site says the games come from GRID data and that the raw GRID files are not published; the header and the footer say so only when the records' `source.provider` is `grid` (`api/source.json` carries it as `provider`), and read "Local data" otherwise.

- Output goes to `site-dist/` (ignored by git); `--out <folder>` chooses another one. An existing folder is replaced only when it is empty or an earlier site of this script.
- `--base /name/` sets the public sub-path (default `/lol-draft-prep/`). `npm run serve:site -- <folder> --base /name/` serves a folder under it and counts requests outside it (`GET /__stats`), which is how a root-absolute URL would show up. An unknown flag, a flag without its value, a bad `--port` or `--base`, or a second folder stops it with a message and exit code 1 before anything is served.
- The output holds the derived game records in full. Anyone who can open the site can download them. Whether and where to publish is a separate decision; nothing here deploys, commits or uploads, and no CI job runs it.

## Project layout

```
src/model/      game record types
src/logic/      pure, unit-tested functions: matching, league reference, judging, counts, candidates, scenes, draft rules, marker spreading
src/champions/  champion catalog (names in both languages, Data Dragon ids) and the portrait loader
src/assets/     Riot Data Dragon portraits and the minimap (see src/assets/ddragon/README.md)
.junie/         working rules for JetBrains Junie in this project
src/data/       data sources (fixtures and local), schema validation, the virtual games
src/state/      reducer and derived view
src/memo/       memo model and browser storage
src/components/ React components
src/i18n/       all UI strings (en, ko)
server/         local-data endpoint for the dev and preview servers
schema/         JSON Schema and an example record
e2e/            Playwright flow, screen checks, the offline-demo test and the screenshot script
scripts/        local reports, the offline demo's build, scan and verification, the static real-data site's build and preview server
```

## Offline demo

```sh
npm run demo:build -- path/to/cloud9-draft-prep-offline-demo.html
npm run demo:check -- path/to/cloud9-draft-prep-offline-demo.html
npm run e2e:install  # once, required before demo:verify
npm run demo:verify
```

`npm run demo:build -- <file.html>` writes **one self-contained HTML file** (about 6.7 MiB including all portraits, the map, the code MIT license, third-party MIT notices for `react`, `react-dom` and `scheduler`, and the separate Riot Games rights notice) that holds the app and the virtual games. Double-click it: it opens from disk (`file://`) in a browser with no server, no install and no network. It uses the same code as the app, with three differences: it never asks a server for local data, it keeps memos and the language choice under names of their own (`cloud9-draft-prep.demo.memos.v1`, `cloud9-draft-prep.demo.locale`) so it never reads or changes what the app itself saved, and the footer says it is the offline demo.

The default build supports user-selected local recordings and opens on the map until one is linked. Add `--map-only` to `demo:build` to reproduce the separate Fearless-only artifact. Both variants keep practice history in memory. `npm run demo:check -- <file.html>` scans the file (no source map, no tag that loads anything, no absolute address except XML names and React's error-help text, no `fetch` or other network API, no local path, setting or secret, no provider data, and all required MIT and Riot notices present). `npm run demo:verify` builds into a temporary folder, scans it, and runs the offline browser suite with every network request blocked: main disk flow, restricted iframe flow, 60-turn English BO3 and 100-turn Korean BO5 hard Fearless series, and the local recording sync test using the bundled synthetic-only clock fixture (`e2e/fixtures/synthetic-clock.webm`, no game footage; override with `VIDEO_TEST_FILE`). Use `FEARLESS_SHOTS` and `VIDEO_SHOTS` for optional screenshot directories. Keep real recordings out of the repository and test suite.

**Restricted frames.** "Save memo" is a plain button, not a form submission. A frame with `sandbox="allow-scripts"` and no `allow-forms` refuses to submit any form (the browser logs "Blocked form submission …" and the handler never runs), and without `allow-same-origin` it has no browser storage either. In such a frame the demo still saves the memo in the screen's memory and reopens it, shows a standing warning in English and Korean (on the Match Scene screen, where memos are saved) that browser storage is blocked and that a reload or closing the page loses the memos, and says the same in the line under the save button. `npm run demo:verify` opens the demo in exactly that frame, saves and reopens a memo (window 10 → 8 minutes → reopen restores 10 minutes, the League reference game and the 4:18 scene), reloads to show the memos are gone and the warning is still there, and checks that nothing but the two local documents was requested. With `allow-same-origin` (or from a file) the memo is stored as before and survives a reload.

## Screenshots

The pro-order practice (the setup, a run of picks, the second bans, the finished draft) and the scene's states (the first involvement, the river moment before it, the fight after it, zoomed, a scene with no recorded position, a lane with one scene) are in the notes folder of the release that added them, with before and after captures; `npm run screenshots` re-creates the three screens below.

Virtual data only. English captures are in [`docs/screenshots/`](docs/screenshots/) and Korean ones in [`docs/screenshots/ko/`](docs/screenshots/ko/), each at 1440×900, 1280×720, 820×1000 and 390×844: the lane compare, the ban-pick board (four picks, bans on both sides, the support slot previewing a League reference candidate) and the Match Scene at 4:18 with a saved memo. The demo memo in the captures is typed by the screenshot script and names the jungler that the League reference game on screen shows; it is never written over a coach's own memos.

The earlier three-layout comparison (`docs/design-candidates/`) is kept as a record; its layouts A and B were retired when the dark three-screen design replaced them.

## Built with JetBrains Junie

JetBrains Junie CLI did three jobs on this project; what it was told, what it did, what Claude reviewed and changed, and the usage it reported
are in [`docs/junie-usage.md`](docs/junie-usage.md), the prompts of the last job word for word in [`docs/junie-run3-prompts.md`](docs/junie-run3-prompts.md),
and the standing rules for Junie in this project in [`.junie/guidelines.md`](.junie/guidelines.md).

1. **Tests.** An independent test file for the jungler window ([`src/logic/window.junie.test.ts`](src/logic/window.junie.test.ts)).
2. **Review.** A read-only review of the metric logic whose nine findings were fixed and pinned with tests ([`src/logic/review-fixes.test.ts`](src/logic/review-fixes.test.ts)).
   Jobs 1 and 2 worked on a copy of the pure logic and the virtual games only.
3. **Four small fixes in the app, with their tests** (Run 3, in a clean export of `main`, with a cleared environment and no MCP servers; Claude reviewed each diff and ran the checks):
   the masthead and footer say "GRID data" only when the records say `grid` and "Local data" otherwise; a fallback to the virtual games is announced on the screen and
   in the console instead of being silent; the highlighted player's name on a narrow Match Scene map gets room next to its neighbours; `npm run serve:site` stops on
   arguments it does not know. A fifth, optional change (measuring the map less often) was written, found to flash one frame wrong on scene changes, and dropped.
   Junie's files are named `*.junie.test.ts(x)` and `*.junie.spec.ts`. Review turned up two problems that Junie's own runs had not: the offline demo scan
   rejected the first wording of the fallback notice, and two first-delivery tests used the wrong scratch folder or a fixed port; Junie fixed both.

In none of the jobs did Junie see GRID data, derived data or the local data folder.

## License

[MIT](LICENSE) for this project's code. Built artifacts ship with `LICENSE`, third-party MIT notices (`react`, `react-dom`, `scheduler`, plus `vite` for the `dist/` modulepreload polyfill), and the separate Riot Games rights notice. Champion names, the champion portraits and the minimap (Riot Games Data Dragon 16.20.1, in `src/assets/ddragon/`) belong to Riot Games and are **not** covered by the MIT license; they are used only to identify champions and the map.
