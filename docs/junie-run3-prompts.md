# Prompts of Junie Run 3 (verbatim)

These are the prompts that were given to JetBrains Junie CLI in Run 3, as sent (see [`junie-usage.md`](junie-usage.md) for what came of them). Every prompt is a rules block followed by the task text of its run. The first two runs got the first version of the rules block; two bullets were added after the first review and every later run got the second version. Nothing in them names a data folder or a path; the name `DRAFT_PREP_DATA_DIR` is the one the README documents, and the names `lol-derived` and `app-data` appear in Run 3b-2 only as part of the pattern that `npm run demo:check` scans for.

## Rules block, first version (runs 3a and 3a-2)

~~~text
Rules for this run (they are also in .junie/guidelines.md, which you must follow):
- Work only inside this project folder. Do not read, list or write any path outside it, and do not follow "..".
- Virtual data only: the games in src/data/fixtures and the example records in schema/examples. Do not look for, request or use any other data. If the task seems to need other data, stop and say so.
- Do not call MCP tools. Do not run git. No push, no deploy, no publishing, no network use other than what npm scripts and the test runners do by themselves. Do not add or change any dependency: do not edit package.json or package-lock.json, and do not run npm install.
- Do not edit .junie/guidelines.md, README.md or anything under docs/.
- Keep the change small: only what the task below asks for. No refactoring of unrelated code, no renaming, no reformatting of files you do not need to change.
- Tests: new test files you write have ".junie." in the file name (for example foo.junie.test.ts, foo.junie.spec.ts) and start with a one-line comment saying Junie wrote them. Edit an existing test file only where the new behaviour makes an old assertion wrong; say which assertion and why. Never weaken or delete a test just to get green.
- Known environment slowness, not caused by your change: two existing tests in server/buildSite.test.ts ("refuses --out pointing at the repo root, a parent folder, or any path inside the repo outside site-dist" and "refuses aliased paths ...") can time out at the default 5 s on this machine. Run the whole unit suite as `npx vitest run --testTimeout=60000`.
- When you are done, answer with: the files you changed, the tests you added, every command you ran with its result (test counts), and anything you are unsure about or chose not to do.
~~~

## Rules block, second version (runs 3b, 3c, 3d, 3d-2, 3e, 3b-2)

It is the first version plus two more bullets at the end (the newline rule and the scratch-folder rule).

~~~text
Rules for this run (they are also in .junie/guidelines.md, which you must follow):
- Work only inside this project folder. Do not read, list or write any path outside it, and do not follow "..".
- Virtual data only: the games in src/data/fixtures and the example records in schema/examples. Do not look for, request or use any other data. If the task seems to need other data, stop and say so.
- Do not call MCP tools. Do not run git. No push, no deploy, no publishing, no network use other than what npm scripts and the test runners do by themselves. Do not add or change any dependency: do not edit package.json or package-lock.json, and do not run npm install.
- Do not edit .junie/guidelines.md, README.md or anything under docs/.
- Keep the change small: only what the task below asks for. No refactoring of unrelated code, no renaming, no reformatting of files you do not need to change.
- Tests: new test files you write have ".junie." in the file name (for example foo.junie.test.ts, foo.junie.spec.ts) and start with a one-line comment saying Junie wrote them. Edit an existing test file only where the new behaviour makes an old assertion wrong; say which assertion and why. Never weaken or delete a test just to get green.
- Known environment slowness, not caused by your change: two existing tests in server/buildSite.test.ts ("refuses --out pointing at the repo root, a parent folder, or any path inside the repo outside site-dist" and "refuses aliased paths ...") can time out at the default 5 s on this machine. Run the whole unit suite as `npx vitest run --testTimeout=60000`.
- When you are done, answer with: the files you changed, the tests you added, every command you ran with its result (test counts), and anything you are unsure about or chose not to do.

- End every file you create or edit with a newline.
- Tests that need scratch folders make them with mkdtemp under os.tmpdir() (as server/localData.test.ts does) and remove them afterwards; never inside the project. To run such tests under the project-only rule, set TEMP and TMP to a throw-away folder inside the project for that one command only, and delete that folder afterwards.
~~~

## Run 3a — fix 1: say GRID data only when the data says so

~~~text
Task 1 of 4: call data "GRID data" only when the data says it comes from GRID.

Problem. The masthead label (src/components/Masthead.tsx) and the footer's "Screen scope and image sources" text (src/components/Footer.tsx) call every non-virtual data folder "GRID data" (src/i18n/en.ts and ko.ts: source.local, source.localDetail, footer.gridSourcesBody). That is wrong when a folder holds records from another provider.

What the data says. Every game record carries source.provider (schema/game-record.schema.json, src/model/game-record.ts), for example "virtual" or "grid".

Wanted behaviour.
1. A small pure function (a new file next to src/data/coverage.ts, or inside it; your choice) that tells the provider of a set of games: the provider name when every record has the same source.provider, otherwise undefined. Plus a function that reads a provider that came over the wire and drops anything that is not a non-empty string (like parseCoverage does for the coverage).
2. The two answers that describe a local data set carry it as a new field "provider" next to "coverage": the dev-server endpoint /api/source (server/vitePlugin.ts) and the static site's api/source.json (scripts/build-site.mjs). Both compute it from the loaded games with the function from 1. Keep every existing field, and the way both are built, otherwise unchanged. Do not change the notices (scripts/notices.mjs, RIOT-NOTICE.txt) or the build script's own output checks.
3. src/data/source.ts: the local GameSource carries the provider (an optional property). chooseSource reads it from the answer. Existing calls of createLocalSource keep working (add the provider as a new last optional parameter).
4. The wording. Provider "grid" (exactly this string): everything stays exactly as today, in English and in Korean ("GRID data · 1694 games", "GRID 데이터 · 1694세트", and the footer text with GRID and the coverage). Any other provider, or none (an older answer without the field): the masthead says "Local data · N games" (Korean "로컬 데이터 · N세트") with the same ", k skipped" / ", k건 제외" rule and the same singular form as today; without a count just "Local data" / "로컬 데이터". The footer's sources text then says, neutrally, that the teams, games and positions are read from a local data folder on this machine and that their provider is not stated; it must not say GRID, virtual or invented. Write that sentence in English and in Korean next to the existing footer strings, keep the Data Dragon sentence and the closing "These screens help prepare a draft ... not a replay and not a game analysis" sentence as they are in the other texts, and keep the coverage sentence when the coverage is known. The virtual demo ("Virtual data", the demo note) and the pending state (source not known yet) do not change.
5. Update comments that now say otherwise (for example the one in Footer.tsx).

Tests (required): unit tests for the provider function (same provider, mixed providers, empty list) and for the wire parser; chooseSource carries the provider from the answer (present, absent, malformed); masthead and footer render tests in both languages for "grid" and for another provider and for none (src/components/chrome.test.tsx has the current ones; its test "never says local data any more" states the old rule and must be rewritten to the new one); in server/buildSite.test.ts, a build from a copy of the example record (schema/examples/virtual-game.example.json) with source.provider changed to "grid" writes provider "grid" into api/source.json, and the unchanged virtual example writes "virtual". Also add a test for the dev-server endpoint if you can do it without starting a server (the localDataPlugin middleware in server/vitePlugin.ts can be called with a fake request and response).

You will probably touch: the files named above, src/i18n/en.ts and src/i18n/ko.ts. Do not touch scripts/notices.mjs. Do not touch e2e/ unless an e2e assertion contradicts the new behaviour (it should not: the e2e runs on virtual data).
Then run: npm run typecheck, npx vitest run --testTimeout=60000, npm run build.
~~~

## Run 3a-2 — follow-up to fix 1

~~~text
Follow-up to Task 1 (your own earlier work in this folder; read the current files first). Review notes from the reviewer, please fix these and nothing else:

1. server/provider.junie.test.ts creates its scratch folders inside the project under site-dist. That must not stay: a failed test would leave junk inside the folder that a real static-site build writes to. Follow the convention of the other server tests (server/localData.test.ts, server/buildSite.test.ts): make scratch folders with mkdtemp under os.tmpdir() and remove them afterwards; the test must not create site-dist or anything else inside the project. To run these tests under your project-only rule, set TEMP and TMP to a throw-away folder inside the project for that one command (as you did before) and delete the folder afterwards; the test code itself must use os.tmpdir().
2. The same file runs three full site builds (virtual, grid, mixed) through spawnSync; each takes several seconds. One build is enough: keep the "grid" case (it proves api/source.json carries provider "grid" and that the games and skipped counts are still written); the virtual and mixed answers are already covered by the middleware test and by the unit tests of inferProvider. Keep the timeout generous.
3. src/data/provider.ts has no comments and no newline at the end of the file. Add a short doc comment for each of the two functions in the style of src/data/coverage.ts (what it returns and when it returns undefined) and end the file with a newline.

Run: npm run typecheck and npx vitest run --testTimeout=60000 server/provider.junie.test.ts src/data src/components (with TEMP and TMP set as described, for the server test), then the whole unit suite once: npx vitest run --testTimeout=60000. Report as before, and list every file you touched.
~~~

## Run 3b — fix 2: make the fallback visible

~~~text
Task 2 of 4: make the fallback to virtual data visible.

Problem. src/data/source.ts chooseSource() silently falls back to the virtual fixture games whenever the data endpoint fails: a data folder that is missing or unreadable (the dev server then answers /api/source with HTTP 500 and a JSON body { error }, see server/vitePlugin.ts), or, in the static real-data site (the build defines __STATIC_DATA__ as true and the app then fetches api/source.json and api/games.json under the site's base path, see dataUrl in source.ts), a source file that cannot be fetched. The coach is then looking at virtual data without being told why; the only sign today is the "Virtual data" label in the masthead.

Wanted behaviour.
1. Intended virtual use stays completely quiet (no notice, no console output): the endpoint answers { kind: "fixture" } (the dev server without DRAFT_PREP_DATA_DIR); the offline demo (OFFLINE_DEMO in src/demo.ts; it never asks a server); and a plain static build with no endpoint at all (network error, or 404, or an answer that is not JSON) when __STATIC_DATA__ is not set.
2. These fallbacks must be visible: (a) the endpoint answered but not OK (for example 500: a data folder that is missing or unreadable); (b) in the static real-data build (__STATIC_DATA__ true) the source file could not be fetched, answered not OK, or was not a readable { kind: "local" } answer. In those cases chooseSource still returns the fixture source (the virtual-data demo keeps working), the returned GameSource carries a small optional description of the fallback (a reason and, when there was one, the HTTP status), and chooseSource calls console.warn once with a clear sentence, the status and the server's error message if the body had one. The console is local, so the message may go there; it can name a local folder, so it must not go on the screen.
3. The screen shows a clear notice while such a fallback is in use: a status line under the masthead (reuse the existing "status-line" look in src/styles/app.css; add at most a few CSS lines if you need them), role="status", data-testid="source-fallback". It says, in English and in Korean (src/i18n/en.ts and ko.ts), that the real data could not be read and that this screen shows the virtual demo data instead, and what to check (the folder named by DRAFT_PREP_DATA_DIR and its permissions, then reload). It must not print the server's message or any path. The masthead keeps saying "Virtual data". Extract the notice as a small component so it can be rendered on its own in a test.
4. Make chooseSource testable for the static case without changing how the app calls it (for example an optional second parameter or an options object whose default is today's behaviour).
5. Nothing else about the loading flow changes: a { kind: "local" } answer followed by a failing /api/games stays the existing error state.

Tests (required): unit tests in the existing style (src/data/source.test.ts uses a fake fetch) for every case in 1 and 2, including "console.warn called once" and "not called" (vi.spyOn); render tests for the notice in both languages (react-dom/server, as src/components/chrome.test.tsx does); and an end-to-end test in a new file e2e/source-fallback.junie.spec.ts (add it to the e2eSpecs list in playwright.config.ts) that makes /api/source answer 500 with page.route and checks that the notice is visible, a console warning was logged, the masthead says "Virtual data" and the lane screen with the virtual games still works; plus the normal case, which shows no notice and logs no warning. Run it with npm run test:e2e (the Chromium for it is already installed inside node_modules).
Do not touch scripts/build-site.mjs or server/vitePlugin.ts unless you must (then say why).
Run: npm run typecheck, npx vitest run --testTimeout=60000, npm run build, npm run test:e2e.
~~~

## Run 3c — fix 3: the highlighted name on narrow maps (with a comment-only carry-over from 3b)

~~~text
Carry-over from the review of Task 2 (do this first, comment only): the doc comment above chooseSource in src/data/source.ts still says "A static build (no endpoint) also lands on the fixtures." Rewrite it so it is true: a plain static build with no endpoint, and the endpoint's own { kind: "fixture" }, give the virtual games quietly; an endpoint error, and an unreadable or missing source file of the static real-data site, give the virtual games with a visible fallback (the notice and a console warning). No code change in that file.

Task 3 of 4: keep the highlighted player's name on narrow maps.

Background. On the Match Scene map (src/components/MatchMap.tsx) a player's name is drawn under the portrait only when the map is at least LABELS_FROM_WIDTH (480 px, src/logic/markers.ts) wide, and always under the jungler being judged and under the player that the list beside the map points at (the highlight: hovering, focusing or pressing a chip of the roster list). The stylesheet (src/styles/app.css, the @container (max-width: 479px) rule near ".marker b" and the ".marker.hl b" rule) already keeps the highlighted player's name on a map narrower than 480 px. But the layout code treats such a player as nameless: in MatchMap the "labelled" flag handed to spreadMarkers is only `mapWidth >= LABELS_FROM_WIDTH || entry.jungler`. The highlight is dropped there, so on a narrow map the highlighted player's name is not given the room a name needs (markerSpacing), and can be cut off by, or cover, a neighbouring portrait or name.

Wanted behaviour. On a map narrower than LABELS_FROM_WIDTH the highlighted player is laid out as labelled, exactly like the jungler. On a wide map, and for every player that is not highlighted, nothing changes (wide map: everyone is labelled; no highlight: the same placement as today). Put the rule "does this player's name get drawn on this map?" into one small exported pure function in src/logic/markers.ts and use it in MatchMap, so the rule can be unit-tested; update the comment on LABELS_FROM_WIDTH if it needs it.
Moving the highlight changes the layout input, so check that portraits do not jump around when no name is in the way, and say in your answer what you found about that.

Tests (required): unit tests in the style of src/logic/markers.test.ts for the new function and for spreadMarkers with a highlighted player on a narrow map (two markers close together, one highlighted: they end up further apart than when nothing is highlighted; on a wide map the highlight changes nothing). Also an end-to-end test in a new file e2e/narrow-map.junie.spec.ts (add it to the e2eSpecs list in playwright.config.ts), in a narrow viewport (for example 400 x 900), on the League reference scene (see openReferenceScene in e2e/scene-focus.spec.ts for how to get there; the 4:18 scene has five players): hover a roster chip and check that the highlighted marker's name is visible and inside the map, and that with no highlight only the judged jungler's name is visible. Run it with npm run test:e2e.
Run: npm run typecheck, npx vitest run --testTimeout=60000, npm run build, npm run test:e2e.
~~~

## Run 3d — fix 4: serve-site and unknown arguments

~~~text
Task 4 of 4: make scripts/serve-site.mjs fail on arguments it does not know.

Problem. scripts/serve-site.mjs (npm run serve:site -- [<site folder>] [--port <n>] [--base <path>]) silently ignores any flag it does not know (for example a misspelled --prot 4191, or --port=4191), and then serves on the default port or folder as if nothing was wrong. A flag that is missing its value (--port at the end of the line, or --base followed by another flag) is not reported either.

Wanted behaviour. Before anything is served, the script checks all arguments and, on the first problem, prints one clear message to stderr and exits with code 1 (like scripts/build-site.mjs does with its fail() helper and its usage line): an unknown flag (anything starting with "-" that is not --port or --base; name it in the message, and for a form like --port=4191 say that the value goes in the next argument), a flag without a value, and more than one site folder. The message ends with the usage line, which is the same synopsis as the comment at the top of the file. The existing checks for --port and --base values keep working; make their failure the same kind of clear message and exit code if they are not already (today they throw). Valid use does not change: no argument, a folder only, --port and --base in any order, with the folder before or after them. Nothing is listened on when an argument is wrong.

Tests (required): the unit-test runner only picks up src/**/*.test.{ts,tsx} and server/**/*.test.ts, so put the test in a new file server/serveSite.junie.test.ts, in the style of server/buildSite.test.ts (it runs the script with spawnSync). Cover: each kind of bad argument gives exit code 1, the message names the argument and nothing is listening; and valid use still serves (start the script on a free port with a temporary folder holding an index.html under --base /x/, request it once over HTTP, check the answer, kill the child process; make sure no child process is left behind).
Run: npm run typecheck, npx vitest run --testTimeout=60000.
~~~

## Run 3d-2 — follow-up to fix 4

~~~text
Follow-up to Task 4 (your own work in this folder; read the current files first). Reviewer note, fix this and nothing else:

Two tests in server/serveSite.junie.test.ts ("serves with no arguments using the default port" and "serves a folder with the default base and port") bind the fixed port 4190. That is the port people keep `npm run serve:site` running on while they work, so these tests fail whenever it is taken. Change them so that no test needs port 4190: keep the check that the default base is /lol-draft-prep/ by passing the folder and an explicit free --port (from freePort()) and no --base; drop the "no arguments" case (it only proved the default port and the default folder, which this fix did not change).

Run: npm run typecheck, npx vitest run --testTimeout=60000 server/serveSite.junie.test.ts, then the whole unit suite once (npx vitest run --testTimeout=60000). Report as before.
~~~

## Run 3e — fix 5 (optional): measure the map less often (not adopted)

~~~text
Task 5 of 5 (optional, only if it stays small and safe): MatchMap measures the map after every render. Measure when a measurement can have changed.

Background. useMapRoom in src/components/MatchMap.tsx measures the map's width and how far the key, the clock badge and the notes along its edges (.map-key, .map-badge, .map-label, .map-zoom) reach into the map, with getBoundingClientRect, in `useLayoutEffect(update)` with no dependency list: after every render (every hover of the roster list, every playback step), plus a ResizeObserver on the map node. The per-render measurement exists for a reason: the notes wrap to more or fewer lines when their text changes (another scene, zoom on or off, another language) without the map itself changing size, so observing only the map's size is not enough. The measured room is what keeps the players' names inside the map and clear of the notes (markerBounds in src/logic/markers.ts).

Wanted. No measurement on every render, and no change in what the screen shows. Measure on mount, when the map is resized, and when one of the measured parts changes size or appears or disappears: observe the map and each of the four kinds of part with a ResizeObserver (observing an element fires an initial callback, which also covers a part that has just appeared; .map-key and .map-label always exist, .map-badge exists with a scene, .map-zoom only while zoomed, so observe again when that set changes). The state keeps updating only when a number changes, as today. When ResizeObserver does not exist (the unit tests run in node, but nothing renders MatchMap there), keep the current behaviour. Keep measureRoom's output exactly as it is.
If you conclude that this cannot be done without risking a visible regression, or it needs more than a small change, do not change MatchMap: say so and explain why instead.

Tests (required if you change the code): an end-to-end test in a new file e2e/map-room.junie.spec.ts (add it to the e2eSpecs list in playwright.config.ts): (1) on the League reference scene (see openReferenceScene in e2e/scene-focus.spec.ts) install a counter around Element.prototype.getBoundingClientRect that counts calls whose `this` is the map or one of its four kinds of part, hover the roster chips back and forth several times, and check that the count did not grow; (2) in a narrow viewport (400 x 900) after changing scene, after toggling the zoom and after switching the language to Korean, every portrait and every drawn name is still inside the map and does not overlap the key, the clock badge or the notes (compare the bounding boxes of .marker .face, .marker b and the parts). Run it with npm run test:e2e.
Run: npm run typecheck, npx vitest run --testTimeout=60000, npm run build, npm run test:e2e.
~~~

## Run 3b-2 — follow-up to fix 2: the offline demo must not name the variable

~~~text
Follow-up to Task 2 (your own earlier work in this folder; read the current files first). A check that you could not run found a problem; fix this and nothing else:

The offline demo is one HTML file that bundles every UI string (src/i18n/en.ts and ko.ts). `npm run demo:check` scans that file and fails when it contains the name DRAFT_PREP_DATA_DIR (see the "local data folder names" rule in scripts/check-offline-demo.mjs), and the new fallback notice (t.source.fallback, in English and in Korean) names that variable. The demo must not name it.

1. Reword t.source.fallback in en.ts and ko.ts so that it still says that real data could not be read, that this screen shows virtual demo data instead, and what to check (that the data folder the app was started with exists and can be read, then reload), but contains none of the names that the "local data folder names" rule lists (DRAFT_PREP_DATA_DIR, lol-derived, app-data, local-data, /derived/), and no other environment variable name.
2. Update the assertions that expect the old words (src/components/source-fallback.junie.test.tsx; check e2e/source-fallback.junie.spec.ts too).
3. Add one unit test that turns this mistake into an automatic check: the English and Korean fallback strings contain none of the names that scripts/check-offline-demo.mjs forbids as "local data folder names" (copy that pattern into the test; do not import the script).

Run: npm run typecheck, npx vitest run --testTimeout=60000 src, and npm run test:e2e (the e2e test of the fallback notice must still pass). Then run the offline-demo check yourself: `npm run demo:build -- demo.html` writes into the project folder, so instead run it as `npm run demo:build -- <a file inside a throw-away folder in the project>.html` and `npm run demo:check -- <that file>`, then delete the folder. Report the demo:check result line by line for the failed rule, and list every file you touched.
~~~
