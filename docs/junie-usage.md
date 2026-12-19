# How JetBrains Junie was used

Junie CLI (version 26.12.1, signed in with the JetBrains subscription that was already registered) did two jobs on this project: it
wrote an independent test file for the jungler window, and it reviewed the metric logic read-only. Everything below is what actually
happened, including what Junie could not be restricted from and what it did not cover.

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

## What this does not cover

- Junie saw the logic and the virtual games only. It did not see the screen, the layouts, the memo flow or the end-to-end test.
- Junie reviewed the code **before** the fixes. The scope folder still holds that snapshot, and the fixed code was not given back for a second
  review; the regression tests are Claude's, written from the review's concrete inputs.
- The review had no input from real records. Whether the numbers behave on real data was checked separately on the local machine by
  Claude, and only pass/fail results leave that machine.
- Neither Junie run evaluated fearless-draft logic; both runs predated the Fearless feature and stayed within the original metric review. The current pro-order practice board models hard Fearless across BO3/BO5 series: champions picked by either team in earlier games are locked (unavailable to pick or ban) for later games, while ordinary bans reset each game.
