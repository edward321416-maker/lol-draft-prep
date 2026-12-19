# E2E Test Fixtures

- `long-games.ts` — Synthetic virtual game record with 11 observations for `e2e/long-list.spec.ts`.
- `synthetic-clock.webm` — Synthetic-only digital clock test video (120 seconds, VP8, 960×540, 8 fps, no audio, no game footage; file `0:00` corresponds to game clock `2:32`). Used by default by `e2e/offline-demo-video.spec.ts` and `e2e/offline-demo-series.spec.ts` so `npm run demo:verify` runs from a clean checkout with zero skipped recording tests. Override with `VIDEO_TEST_FILE` if testing another synthetic file; never commit real match recordings.
