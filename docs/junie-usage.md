# How JetBrains Junie was used

Junie CLI (version 26.12.1, signed in with the JetBrains subscription that was already registered) did three jobs on this project: it
wrote an independent test file for the jungler window (Run 1), it reviewed the metric logic read-only (Run 2), and it made four small
fixes in the app itself, with their tests (Run 3). Everything below is what actually happened, including what Junie could not be
restricted from and what it did not cover. Runs 1 and 2 ran in a reduced copy of the logic; Run 3 ran in a clean export of `main` and is
described in its own section, with its own safety measures.

## Scope and safety

- **Isolated folder.** Junie never ran in this repository. It ran in `../junie-scope` (outside the repository, not committed), a copy of
  only what the task needs: `src/model`, `src/logic`, the virtual games in `src/data/fixtures`, `package.json`, `tsconfig.json`, the
  Vitest config and a `.junie/guidelines.md` written for that folder. No provider data, no derived data, no screenshots, no app code.
- **Synthetic data only.** The games in that folder are the invented ones from `src/data/fixtures` (made-up teams and leagues, real champion
  names). The local derived-data folder and the real-data screens were not copied, named in a prompt or opened in a Junie session.
- **No publishing.** No push, no remote, no pull request, no deploy. No recorded Junie step ran `git`, and nothing from the runs was uploaded.
- **Output goes back by hand.** Junie's files stayed in `../junie-scope`. Claude read them, ran them in this repository and copied
  over what was accepted.

The repository's own `.junie/guidelines.md` (committed) carries the same rules for anyone who opens the project in a JetBrains IDE:
virtual data only, no MCP tools, no paths outside the project, no publishing, the commands, how the numbers work, and the test conventions.

### What is enforced and what is not

The scope is a **working instruction plus an after-the-fact check**, not a technical sandbox. Junie reads the user's global MCP
configuration at start-up, and trying to switch off its editing tools with `--allowed-tools` (a probe run that only allowed
`open,open_entire_file`) also removed the ability to create files and run the terminal, so that route was dropped. What backs the claim
below is the guideline text plus an inspection of Junie's own session transcripts afterwards.

## Commands

Junie was started from PowerShell with an empty piped stdin (without it the CLI throws an `IOException` while reading piped input):

```powershell
$exe = "…\junie\versions\4289.3\junie\junie.exe"
Set-Location ..\junie-scope
'' | & $exe --project ..\junie-scope --trust-project --skip-update-check --max-steps 80 `
    --output-format json --json-output-file ..\junie-runs\<run>.json --task $task
```

| Run | Output file (outside the repository) | Session |
| --- | --- | --- |
| 1 · tests | `../junie-runs/run1-tests.json` | `session-261213-205731-zrgi` |
| 2 · review | `../junie-runs/run2-review.json` | `session-261213-210547-12yo` |

## Run 1 — independent tests for the window

**Prompt (verbatim):** write Vitest tests for the jungler-window behaviour of the logic in `src/logic`; read `game-record.ts`, `judge.ts`,
`pressure.ts`, `scenes.ts` first; create exactly one new file, `src/logic/window.junie.test.ts`, and change nothing else; cover
(1) the three judgements with windows 600 and 480, (2) the boundary — an event exactly at the end counts, one second later does not,
(3) which event types count as involvement, (4) the other side's jungler does not count, (5) early data that stops before the window end,
(6) an unclear or swapped lane, (7) `lanePressure` denominators, finished games, patch range and the two windows, (8) `buildScenes` with
a window and the kill-beside-fight rule; build small synthetic `GameRecord`s; run `npm test`; if a test fails because the code looks wrong,
keep the test, change no source file and report expected versus actual; follow `.junie/guidelines.md`.

**Result.** One new file, 49 tests, all passing in the scope folder (`npm test`, `npm run typecheck`). It is committed here as
`src/logic/window.junie.test.ts`; the only edit is the two-line header comment saying who wrote it. It also passes in this repository
(`npm test`), including after the fixes below. Junie found no failing behaviour in its own tests.

**What it added.** It pins the closed `[0, W]` interval at both ends for both windows, separates "the other jungler" from "this side's
jungler", checks that an observation gap (`insufficient`) never enters a denominator, and checks that the same games give different counts
for 600 and 480. The scope folder held none of Claude's tests (Junie searched for existing test files and found none), so these were written independently.

## Run 2 — read-only review of the metric logic

**Prompt (verbatim):** review `judge.ts`, `pressure.ts`, `sample.ts`, `laneLead.ts`, `decision.ts`, `scenes.ts` and (only
`expectedOpponentSet` and `suggestCandidates`) `candidates.ts` for wrong window boundaries, wrong denominators, double counting, states
that cannot be reached or are reached wrongly, interval maths (Wilson, Student t, pool widening, lead edge), sign errors when a lead is
turned to the candidate's side, and tie-breaking that can change between runs; change no existing file; write one new file, `REVIEW.md`,
with severity, file and line, what is wrong, a concrete input, and the correct behaviour; say what was checked where nothing was found.

**Result.** `REVIEW.md` with nine findings (five medium, four low) and a list of what it checked and found correct (window boundary,
denominators, Wilson formula, t table, sample variance, pool widening, signs, lead-edge thresholds). Junie ran small throwaway Node checks
and `npm test` (49 passing); inside the run it used two of its own review sub-agents (`lead-reviewer`, `window-reviewer`).

### Findings and what was done

Every finding was checked against the code and got a regression test in `src/logic/review-fixes.test.ts` (or the updated
`decision.test.ts`). Eight of the fixes (findings 1 to 8) and the t-table rounding were then reverted one at a time to confirm that the
matching test fails without them; finding 9 is pinned by the changed assertion in `decision.test.ts`.

| # | Junie's finding | Severity | Disposition |
| --- | --- | --- | --- |
| 1 | The Wilson endpoint can come out as `0.9999999999999999` (e.g. 4 of 4 games), so equal shares (team 4/4, league 8/8) read as "below league"; likewise a tiny positive low end gives a false "above" | medium | **Fixed** — endpoints within 1e-12 of 0 or 1 are snapped; tests for 4/4, 10/10, 14/14, 19/19, 34/34 and the 0-of-n end, plus the verdicts |
| 2 | Events before game time 0 count as a jungler fight and appear as scenes | medium | **Fixed** — `t >= 0` in `judgeLane` and `buildScenes` |
| 3 | The bot lane fixes the ADC of the most common *pair*, not the most often faced ADC | medium | **Fixed** — the most frequent ADC is held, then the supports that came with it |
| 4 | A kill is hidden by any simultaneous fight in the lane, even an unrelated one | medium | **Fixed** — a kill is folded into a fight only if everyone in the kill is in the fight |
| 5 | With no history the fallback can suggest the same champion as ADC and support | medium | **Fixed** — the held ADC is never used as a support filler |
| 6 | A memo pointing at a hidden kill reopens an unrelated scene at the same second | low | **Fixed** — it opens the fight that stands for the kill |
| 7 | The usual pick's runners-up list is cut at three | low | **Fixed** — all other sets are returned |
| 8 | Evidence order uses `localeCompare` for the last tie-break, which can tie two distinct ids | low | **Fixed** — plain code-unit comparison |
| 9 | An equal lead has no reason although every "no edge" result is meant to explain itself | low | **Fixed** — new reason `level`, with its sentence in both languages |

While checking Junie's "t table is right" note, Claude also made `tCritical95` round a fractional degree of freedom down instead of
reading past the table (not a Junie finding; covered by the same test file).

Nothing in the review changed a number the audit had verified: the 30 team/lane pressure counts that were cross-checked against the
audit's independent recomputation still match after the fixes.

## Run 3 — four small fixes

Junie wrote the code and the tests of four fixes in the app. Claude wrote the prompts, read every diff, ran the checks, found two
problems that Junie's own runs had not, and published; Claude did not write or edit any source code of the fixes (the only edits to
Junie's files are listed under "What Claude changed"). The prompts, word for word, are in [`junie-run3-prompts.md`](junie-run3-prompts.md).

### Where and how it ran

- **A clean export of `main`.** `git archive` of the commit before these fixes, in a scratch folder outside the repository, with a
  throw-away git repository of its own (one baseline commit, no remote) so that each run could be read as a diff. `npm ci` and the
  Chromium for the end-to-end tests were installed inside that folder. Nothing was copied back by Junie: Claude applied each accepted diff
  to the repository by hand.
- **A pre-flight check before every run.** A script refused to start unless the folder held no `site-dist`, no app-data folder, no
  `notes/`, no `.env`, no provider-data files, and the working tree was clean (everything of the earlier run committed in the scratch repository).
- **A minimal environment.** Junie was started with the system variables, a `PATH` of the Windows folders and Node.js only (no git, no
  GitHub CLI), `TEMP`/`TMP` and the npm cache on another drive, and stdin closed. No tokens, no agent variables, no `DRAFT_PREP_DATA_DIR`.
- **No MCP servers.** `--mcp-default-locations=false` was added, so the user-level MCP servers that Runs 1 and 2 had registered at
  start-up were not loaded at all. `--cache-dir` pointed at a folder outside the export. The rest is as in Runs 1 and 2:

```powershell
# environment cleared first, then only what is listed above; stdin closed (empty)
junie.exe --project <export> --trust-project --skip-update-check --max-steps <n> `
    --mcp-default-locations=false --cache-dir <folder outside the export> `
    --output-format json --json-output-file <run>.json --task <prompt>
```

- **Same limits as before.** Still a working instruction plus an after-the-fact check, not a sandbox. The prompts repeat the project-only,
  virtual-data-only, no-MCP, no-git, no-new-dependency rules from `.junie/guidelines.md`; Junie obeyed the project-only rule so literally that it
  pointed `TEMP`/`TMP` into the project for its test runs and mostly left out the tests that touch the folder above it (see "Checks").

| Run | Session | Max steps | Output file (outside the repository) |
| --- | --- | --- | --- |
| 3a · fix 1 | `session-261220-235803-1jqx` | 100 | `../junie-runs/run3a-provider.json` |
| 3a-2 · fix 1 follow-up | `session-261221-000617-1v07` | 60 | `../junie-runs/run3a2-followup.json` |
| 3b · fix 2 | `session-261221-001430-vpme` | 120 | `../junie-runs/run3b-fallback.json` |
| 3c · fix 3 | `session-261221-003048-1d2a` | 120 | `../junie-runs/run3c-narrow-map.json` |
| 3d · fix 4 | `session-261221-005406-adjk` | 80 | `../junie-runs/run3d-serve-site.json` |
| 3d-2 · fix 4 follow-up | `session-261221-010325-c8di` | 50 | `../junie-runs/run3d2-followup.json` |
| 3e · fix 5 (not adopted) | `session-261221-010721-16bo` | 120 | `../junie-runs/run3e-measure.json` |
| 3b-2 · fix 2 follow-up | `session-261221-013210-c8e3` | 80 | `../junie-runs/run3b2-followup.json` |

### The fixes

| # | What was wrong | What Junie changed | Junie's tests |
| --- | --- | --- | --- |
| 1 | The masthead and the footer said "GRID data" for any local data folder. | `src/data/provider.ts` (the provider of a set of games, and a reader for one that came over the wire); the dev-server `/api/source` and the build's `api/source.json` carry it as `provider`; the masthead and the footer say GRID only for provider `grid` and otherwise "Local data" (English and Korean). Notices and the build's own checks are unchanged. | The provider functions, the parsing in `chooseSource`, masthead and footer in both languages for `grid`, another provider and none, the dev-server middleware, and a static-site build whose `api/source.json` carries `grid`. |
| 2 | `chooseSource` silently fell back to the virtual games when the data endpoint failed. | An endpoint error, or an unreadable source file in the static real-data build, still gives the virtual games but marks the source with the fallback, logs one `console.warn` (status and the server's message, console only) and shows a status line under the masthead (`SourceFallback`, both languages, no path and no server message). The endpoint's own `{ kind: "fixture" }`, the offline demo and a plain static build with no endpoint stay quiet. | Every quiet and every visible case with `console.warn` spies, the notice in both languages, an end-to-end test with `/api/source` answering 500 (notice, warning, "Virtual data", the lane screen still works) and the normal case. |
| 3 | On a map under 480 px the stylesheet drew the highlighted player's name, but the layout handed `spreadMarkers` `labelled: false` for that player, so the name had no room. | `isMarkerLabelled(mapWidth, jungler, highlighted)` in `src/logic/markers.ts`, used by `MatchMap`. Wide maps and players that are not highlighted are laid out as before; portraits that are already apart stay put. | The rule, `spreadMarkers` with a highlight on a narrow and a wide map, and an end-to-end test at 400 px. |
| 4 | `scripts/serve-site.mjs` ignored flags it did not know. | Every argument is checked before listening; an unknown flag (with a hint for `--port=4191`), a flag without a value, a bad `--port`/`--base` or a second folder print one message and the usage line and exit with 1. | `server/serveSite.junie.test.ts`: each kind of bad argument (exit code, message, port still free) and valid use in any order. |
| 5 (optional) | `MatchMap` measures with `getBoundingClientRect` after every render. | Junie replaced that with `ResizeObserver`s on the map and its four kinds of edge part. **Not adopted** (see below). | Three end-to-end tests; not committed. |

Test counts: the unit suite went from 410 to 472 tests (all 62 new ones are Junie's, in nine new files; one existing test file, `chrome.test.tsx`, was edited), the
end-to-end suite from 168 to 171.

### What Claude reviewed, found and did

- **Fix 1, follow-up 3a-2.** The first delivery made its scratch folders inside the project under `site-dist` (a failed test would have left
  files in the folder a real site build writes to), ran three full site builds where one proves the point, and left the new module without
  comments. Junie moved the scratch folders to `os.tmpdir()` like the other server tests, kept one build and added the comments. Claude then
  started the dev server on two local folders of the virtual games, one with every record's provider rewritten to `grid`: "Local data · 19 games" and
  the neutral footer text for the first, "GRID data · 19 games" and the GRID text for the second, in both languages.
- **Fix 2, follow-up 3b-2.** Junie's run did not run `npm run demo:check` (it was not in the prompt). Claude's check on the clean export failed one of its
  33 rules: the offline demo bundles every UI string, and the new notice named the environment variable, which that scan forbids. Junie reworded the
  notice (English and Korean), and added a unit test that keeps the names the scan forbids out of both strings; the scan then passed 33 of 33.
  Claude also started the dev server on a folder that does not exist: the notice, one console warning with the status and the error text (twice
  in development only, because React's strict mode runs the effect twice), "Virtual data" in the masthead, and no path on the screen.
- **Fix 3.** Claude measured the defect before accepting the fix: on the League reference game at 400 px and at 360 px, every scene, every player
  in turn pointed at from the list (19 checks each), the highlighted name was drawn over a neighbouring portrait in 16 of 19 (400 px) and 18 of
  19 (360 px) checks with the old rule. With the fix: 0 of 19 at 400 px and 2 of 19 at 360 px; both remaining cases are the judged jungler, whose
  name already had label spacing before the fix and which is not changed by it.
- **Fix 4, follow-up 3d-2.** Two of the first tests bound port 4190, the port the README tells people to keep `serve:site` on; they would fail
  while it is in use. Junie replaced them with tests on a free port.
- **Fix 5 was tried and dropped.** Junie's version passed its own tests and the whole end-to-end suite (174 tests). Claude compared the old and
  the new code over 168 settled states (seven widths from 320 to 1440 px, both languages, every scene, zoomed and not): the layouts were identical.
  But sampling the first animation frame after a scene change at 320 to 400 px, 16 of 48 changes showed a layout that differed from the
  settled one, against 0 of 48 with the old code: the room is measured after the browser has laid out the page instead of before it is
  painted, so one frame can show the previous measurement. The change was meant to save a few layout reads per render; it was not worth a
  visible flash, and it is not in the repository. A version that applies the measurement synchronously inside the observer callback
  (`flushSync`) was not tried.
- **Claude's own full checks on a clean export of the final commit:** see "Checks" below.

### What Claude changed

- Appended the missing final newline to 13 new files that Junie wrote (its file tool wrote none): the new test files and `provider.ts`,
  `SourceFallback.tsx`. No other character of them was edited.
- Edited four sentences of the README that the fixes made untrue (the fallback, the header label, the notices of a built site, `serve:site`)
  and its "Built with JetBrains Junie" section, and wrote this section and `junie-run3-prompts.md`.
- Removed the scratch folders that Junie's test runs left behind in the export (they were never in the repository).
- No source file of the fixes was written or edited by Claude. Fix 5's diff was dropped, not edited.

### Checks

Run by Claude on a clean export of the final commit (`npm ci` there): `npm run typecheck`; `npm test` (472 passed, 40 files); `npm run build`;
`npm run demo:build` and `npm run demo:check` (33 of 33); `npm run demo:verify` (33 of 33 and its browser test, 10 passed); `npm run test:e2e` (171 passed: 168 that were there before plus the 3 new ones). The first end-to-end run in that export ended after 22 seconds when the browser's worker processes crashed (Playwright reported "Target crashed" and a worker exit code of 3221226091: 9 passed, 10 failed, 152 not run;
the 10 were spread over unrelated specs and included the two new Junie specs, so the run says nothing about them). The same command run again passed in full, and nothing was changed between the two runs.
Junie ran the pieces of this that its project-only rule allowed: its typecheck, build and end-to-end runs, and the unit tests; in most reports it
said it had left out `server/buildSite.test.ts`, whose tests resolve the folder above the project (in Run 3d it ran the whole suite, 472 passed, with `TEMP` pointed at `site-dist`). Two tests in that file ("refuses
--out pointing at the repo root ..." and "refuses aliased paths ...") time out at the default 5 s on this machine when it is busy; they did on the
unchanged export too and pass otherwise.

### What Junie's session records show for Run 3

Checked after the runs in `~/.junie/sessions/<session>/transcript.md`, as for Runs 1 and 2:

- **All eight sessions:** no MCP entry, no `git` command, no path outside the export. Together 130 file reads, 34 searches, 41 commands (typecheck, unit
  tests, build, end-to-end runs, scratch-folder housekeeping, and in the last run the demo build and scan), and 22 file-edit steps. Junie again read
  its own bundled skill definitions (for example `test-master`), and used one sub-agent in each of Runs 3a and 3b.
- **Real data.** None of the sessions names the local derived-data folder, a data path or this repository's folder. The name `DRAFT_PREP_DATA_DIR`
  appears because the code and the tests use it; the names `lol-derived` and `app-data` appear in Run 3b-2 as part of the pattern that the demo scan
  forbids, which the prompt quoted.

## What Junie's session records show

Checked after both runs in `~/.junie/sessions/<session>/transcript.md` and `~/.junie/logs/`:

- **Run 1:** 9 reads (8 project files and Junie's own `test-master` skill definition), 1 search, the test file written, and
  `npm run typecheck` and `npm test` run.
- **Run 2:** 15 reads (14 project files and Junie's own `code-reviewer` skill definition), 6 searches, 9 terminal runs (`node` one-liners
  on the synthetic fixtures, `node --version`, `npm test`; one of them failed on shell quoting and was re-run), one file written (`REVIEW.md`).
- **MCP.** Junie registers the user's global MCP servers at start-up. In both runs `node_repl` failed to start and `github` stayed in
  "requires authorization". No transcript entry is an MCP tool call, and no entry names a path outside the project folder.
- **Real data.** The names of the local derived-data folder and its environment variable, and of this repository, appear zero times in
  either log.

Limits of that evidence: it comes from Junie's own records on the machine, not from an external audit, and it was read by Claude.

## Usage reported by Junie

From the `llmUsage` block of each JSON output (the CLI does not state a unit for `cost`; the values are copied as printed):

| Run | Models (calls) | Output tokens | `cost` as printed |
| --- | --- | --- | --- |
| 1 · tests | gpt-6.1-terra (6), gpt-6-luna (19), gpt-5.4-nano (1) | 7,487 | 0.0883 |
| 2 · review | gpt-6.1-terra (41), gpt-6-luna (85), gpt-5.4-nano (1) | 30,540 | 0.4080 |

Both runs used the logged-in JetBrains subscription. No plan, top-up or purchase was made for this work.

Run 3, from the `llmUsage` block of each JSON output (units as printed, as above):

| Run | Models (calls) | Output tokens | `cost` as printed |
| --- | --- | --- | --- |
| 3a · fix 1 | gpt-6.1-terra (38), gpt-6-luna (80), gpt-5.4-nano (1) | 17,943 | 0.3419 |
| 3a-2 · fix 1 follow-up | gpt-6.1-terra (12), gpt-6-luna (25), gpt-5.4-nano (1) | 8,601 | 0.1215 |
| 3b · fix 2 | gpt-6.1-terra (36), gpt-6-luna (80), gpt-5.4-nano (1) | 18,412 | 0.3604 |
| 3c · fix 3 | gpt-6.1-terra (27), gpt-6-luna (54), gpt-5.4-nano (1) | 9,774 | 0.2472 |
| 3d · fix 4 | gpt-6.1-terra (10), gpt-6-luna (29), gpt-5.4-nano (1) | 9,080 | 0.1144 |
| 3d-2 · fix 4 follow-up | gpt-6.1-terra (10), gpt-6-luna (17), gpt-5.4-nano (1) | 3,106 | 0.0625 |
| 3e · fix 5 (not adopted) | gpt-6.1-terra (15), gpt-6-luna (35), gpt-5.4-nano (1) | 7,419 | 0.1450 |
| 3b-2 · fix 2 follow-up | gpt-6.1-terra (19), gpt-6-luna (41), gpt-5.4-nano (1) | 5,732 | 0.1170 |
| **Total** | 536 calls | 80,067 | 1.5099 |

Run 3 used the same logged-in subscription; no plan, top-up or purchase was made.

## What this does not cover

- Junie saw the logic and the virtual games only. It did not see the screen, the layouts, the memo flow or the end-to-end test.
- Junie reviewed the code **before** the fixes. The scope folder still holds that snapshot, and the fixed code was not given back for a second
  review; the regression tests are Claude's, written from the review's concrete inputs.
- The review had no input from real records. Whether the numbers behave on real data was checked separately on the local machine by
  Claude, and only pass/fail results leave that machine.
- Run 3 changed the app's screens, but Junie never looked at one: it saw the code and the end-to-end results, not a picture. Claude looked at
  the notice and at the narrow map in a browser.
- Run 3's evidence is again Junie's own records on the machine, read by Claude. The environment was cleared and the MCP servers switched off,
  but nothing stopped Junie technically from reading a path outside the export; the transcripts show that it did not.
- Fix 1 relies on every real record carrying `source.provider: "grid"`. The code and its tests cannot show that for the real data; the site build
  writes the provider it finds into `api/source.json`, and that is where it was checked (see the release notes of the deployment).
- Neither Junie run evaluated fearless-draft logic; both runs predated the Fearless feature and stayed within the original metric review. The current pro-order practice board models hard Fearless across BO3/BO5 series: champions picked by either team in earlier games are locked (unavailable to pick or ban) for later games, while ordinary bans reset each game.
