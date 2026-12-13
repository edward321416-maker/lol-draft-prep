> **Retired (2026-12-14).** This is the record of the three-layout comparison made on the light theme. Layouts A and B and the `design:compare` command were removed when the dark three-screen design (lane compare, ban-pick board, Match Scene) replaced them; the images and numbers below describe the screens as they were then.

# Design comparison: three layouts for the coach's draft decision

All three are the real app on the virtual games, not mock-ups. They differ only in how the same facts are arranged.
Open them with `?layout=a`, `?layout=b` or `?layout=c` (c is the default), or regenerate the captures and the numbers below with

```sh
npm run design:compare      # builds the app, serves it on port 4179, writes this folder
```

| | A. Lane strip and side panel | B. Decision table | C. Lane columns (adopted) |
| --- | --- | --- | --- |
| Idea | The approved first screen: a strip of three lane cards, the candidates of the selected lane in a side panel | One table, a row per lane: opponent, candidate A, candidate B, edge | Three equal columns side by side, each with the lane's facts and both candidates, edge line at the bottom |
| First screen, 1440x900 | ![A](a-1440x900-first-screen.png) | ![B](b-1440x900-first-screen.png) | ![C](c-1440x900-first-screen.png) |
| Phone, 390x844 (full page) | ![A](a-390x844-full.png) | ![B](b-390x844-full.png) | ![C](c-390x844-full.png) |

## The coach's questions

1. In each lane, which of my two candidates is better supported? (gold lead and its sample, `n / m`, the edge line)
2. How often does their jungler come to each lane compared with the league? (pressure)
3. What do they usually play, and how sure is that? (usual pick with its share)
4. Show me the scenes of a candidate in another lane.
5. Write the decision down (the memo).

Questions 1 to 3 need 20 facts: 6 exact-matchup counts, 5 gold leads (the bot lane's two candidates share one ADC lead, so it is one fact, not two), 3 pressures, 3 usual picks, 3 edge lines. The 95% intervals and the 15:00 values are folded away behind one switch in all three layouts, so they are not counted among the facts on the first screen.

## Measured on the virtual games

| Layout | Screen | Facts on the first screen | Clicks to see all 20 facts | Clicks to open top-lane B scenes | Memo from the top | Page height |
| --- | --- | --- | --- | --- | --- | --- |
| A | 1440x900 | 9 / 20 | 2 | 2 | 1173 px | 1475 px |
| A | 1280x720 | 7 / 20 | 2 | 2 | 1311 px | 1613 px |
| A | 390x844 | 7 / 20 | 2 | 2 | 2199 px | 2645 px |
| B | 1440x900 | 19 / 20 | 0 | 1 | 1632 px | 1934 px |
| B | 1280x720 | 13 / 20 | 0 | 1 | 1710 px | 2011 px |
| B | 390x844 | 5 / 20 | 0 | 1 | 3415 px | 3861 px |
| C | 1440x900 | 20 / 20 | 0 | 1 | 1464 px | 1766 px |
| C | 1280x720 | 15 / 20 | 0 | 1 | 1466 px | 1768 px |
| C | 390x844 | 6 / 20 | 0 | 1 | 3271 px | 3717 px |

"On the first screen" means fully inside the viewport with no scrolling and no click. The numbers are in `metrics.md` and `metrics.json`.

## Reading it

- **A** hides two thirds of the candidates behind lane switches: only the selected lane's two candidates are shown, so seeing all six takes two clicks and opening another lane's scenes takes two. It is the shortest page and keeps the memo closest, which is why it stays reachable.
- **B and C** put all six candidates, all three pressures and all three edge lines on a 1440x900 screen and open another lane's scenes in one click. After the gold lead became one control-group block per lane with its details folded, C shows all 20 facts at 1440x900 and 15 at 1280x720, B 19 and 13. The rest of the criteria below decide between them.
- Both B and C carry the same honesty safeguards as A: the "few games" tags, the interval on every gold lead, the "above / in line / below league" tag on the pressure, the usual pick with its share, and the footnote that the gold lead is a snapshot at 10:00 and 15:00 that the jungler window does not change.

| Criterion | A | B | C |
| --- | --- | --- | --- |
| Three lanes side by side, as the owner approved for the first screen | yes (strip) | no: rows stack | yes (columns) |
| All six candidates comparable without switching | no | yes | yes |
| Candidate A and B of one lane next to each other | in the panel | side by side in a row | stacked in a column |
| Lane facts (usual pick, pressure) and verdict in one place | split between strip and panel | one row | one column |
| Phone: page length | 2645 px | 3861 px | 3717 px |
| Semantics | buttons and a panel | a real table with row headers | labelled sections |

## Decision

**C is adopted.** It makes the whole draft decision readable on one screen, slightly more of it than B, and it is the only one of the two that keeps the owner's approved "three lanes side by side" first screen, with columns of equal height in a fixed order. B's table reads well across lanes but stacks the lanes, and its phone layout is the longest. What C gives up against A: the old strip's one-line matchup per lane (the pair now sits in each candidate's gold-lead line) and a memo that is about 300 px further down on a desktop.

## Limits of this comparison

It is a heuristic evaluation. No coach used these screens, and "visible on the first screen" is not "understood". The numbers measure how much a coach has to click, scroll and look at, on invented games. A short session with real coaches on the adopted layout would be the real test.
