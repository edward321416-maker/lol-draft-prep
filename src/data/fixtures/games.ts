import type { GameRecord } from "../../model/game-record.ts";
import { buildGame, D, F, G, K, O, Q, R, S, W, type GameSpec } from "./builder.ts";

/**
 * The virtual game set. Teams, leagues and events are invented; only champion names are real.
 *
 * The scenario the tests and screenshots rely on (default patch range 26.18-26.20, the newest season, opponent Harbor Hawks,
 * who usually play Gnar / Taliyah / Lucian + Nami):
 *   Bot  Ezreal + Braum  2 of 3 games with a Hawks jungler fight (3:42 dive, 4:31 fight, one quiet game).
 *   Bot  Ezreal + Karma  1 of 2 judgeable games (4:18 river fight); a third game is cut off at 3:00.
 *   Bot  Ezreal + Lulu   never faced by the Hawks: League reference games from Delta Drift v Lantern Club.
 *   Top  Renekton        1 of 3 judgeable games (a fourth game has an unclear lane).
 *   Mid  Ahri            2 of 2 judgeable games (a third game is a lane swap).
 * Games VG-013 to VG-017 are near misses that the reference search must leave out.
 */
const specs: GameSpec[] = [
  // ---- Harbor Hawks games ----
  {
    n: 1, series: 1, game: 1, league: "harbor", patch: "26.18",
    blue: ["DEL", "Renekton/Sejuani/Ahri/Ezreal/Braum"],
    red: ["HAW", "Gnar/Vi/Taliyah/Lucian/Nami"],
    lanes: {
      top: [S(110), W(240, "DEL")],
      mid: [S(150), R(190, "HAW"), F(204, "HAW"), O(120)],
      bot: [S(170), R(205, "HAW"), D(222, "HAW")],
    },
  },
  {
    n: 2, series: 1, game: 2, league: "harbor", patch: "26.18",
    blue: ["HAW", "Gnar/Vi/Taliyah/Lucian/Nami"],
    red: ["DEL", "Rumble/Viego/Orianna/Ezreal/Karma"],
    lanes: {
      top: [S(120), R(215, "HAW"), F(230, "HAW")],
      mid: [S(160), W(250, "HAW")],
      bot: [S(180), R(240, "HAW", "none"), F(258, "HAW", "partial")],
    },
  },
  {
    n: 3, series: 2, game: 1, league: "harbor", patch: "26.19",
    blue: ["HAW", "Gnar/Vi/Taliyah/Lucian/Nami"],
    red: ["LAN", "Renekton/Nidalee/Ahri/Ezreal/Braum"],
    lanes: {
      top: [S(100), G(188, "HAW")],
      mid: [S(140), R(225, "HAW"), F(238, "HAW")],
      bot: [S(175), R(250, "HAW"), F(271, "HAW")],
    },
  },
  {
    n: 4, series: 2, game: 2, league: "harbor", patch: "26.19",
    blue: ["NOR", "Jayce/Lee Sin/Syndra/Ezreal/Karma"],
    red: ["HAW", "Gnar/Vi/Taliyah/Lucian/Nami"],
    coverage: [0, 180],
    lanes: { top: [S(100)], mid: [S(120)], bot: [S(150), W(170, "HAW")] },
  },
  {
    n: 5, series: 3, game: 1, league: "harbor", patch: "26.20",
    blue: ["HAW", "Gnar/Vi/Taliyah/Lucian/Nami"],
    red: ["COP", "Renekton/Maokai/Orianna/Ezreal/Karma"],
    assignment: { top: "unclear" },
    lanes: {
      top: [S(110), F(200, "HAW")],
      mid: [S(150)],
      bot: [S(170), W(300, "COP"), G(560, "HAW")], // a visit after 8:00: counts in the 10-minute window only
    },
  },
  {
    n: 6, series: 3, game: 2, league: "harbor", patch: "26.20",
    blue: ["DEL", "Renekton/Sejuani/Ahri/Ezreal/Braum"],
    red: ["HAW", "Gnar/Vi/Taliyah/Lucian/Nami"],
    assignment: { mid: "swapped" },
    lanes: {
      top: [S(130)],
      mid: [S(140), F(260, "HAW")],
      bot: [S(160), K(250), W(280, "DEL")],
    },
  },
  {
    n: 7, series: 4, game: 1, league: "harbor", patch: "26.20",
    blue: ["HAW", "Gnar/Vi/Azir/Jinx/Thresh"],
    red: ["NOR", "Rumble/Lee Sin/Ahri/Ezreal/Braum"],
    coverage: [0, 480], // the early data stops at 8:00: no visit seen proves nothing for a 10-minute window
    lanes: { top: [S(120)], mid: [S(130)], bot: [S(140)] },
  },
  {
    n: 8, series: 5, game: 1, league: "harbor", patch: "25.23",
    blue: ["HAW", "Gnar/Vi/Taliyah/Lucian/Nami"],
    red: ["LAN", "Renekton/Viego/Ahri/Ezreal/Braum"],
    lanes: {
      top: [S(110), R(180, "HAW"), D(196, "HAW")],
      mid: [S(140)],
      bot: [S(170), D(216, "HAW")],
    },
  },
  {
    n: 9, series: 5, game: 2, league: "harbor", patch: "26.19", status: "unfinished",
    blue: ["HAW", "Gnar/Vi/Taliyah/Lucian/Nami"],
    red: ["LAN", "Renekton/Viego/Ahri/Ezreal/Braum"],
    lanes: {
      top: [S(110), D(190, "HAW")],
      mid: [S(140), F(200, "HAW")],
      bot: [S(170), D(210, "HAW")],
    },
  },
  {
    n: 10, series: 7, game: 1, league: "harbor", patch: "26.18",
    blue: ["HAW", "Jax/Vi/Azir/Lucian/Nami"],
    red: ["COP", "Fiora/Maokai/Syndra/Kai'Sa/Rell"],
    lanes: { top: [S(120), G(540, "HAW")], mid: [S(130)], bot: [S(140), W(260, "HAW")] },
  },

  // ---- League games between other Harbor League teams ----
  {
    n: 11, series: 6, game: 1, league: "harbor", patch: "26.19",
    blue: ["DEL", "Camille/Sejuani/Ahri/Ezreal/Lulu"],
    red: ["LAN", "Gnar/Nidalee/Taliyah/Lucian/Nami"],
    lanes: {
      top: [S(120)],
      mid: [S(130)],
      bot: [S(185), R(205, "LAN"), D(222, "LAN"), F(258, "LAN"), Q(258, "LAN")],
    },
  },
  {
    n: 12, series: 6, game: 2, league: "harbor", patch: "26.20",
    blue: ["NOR", "Poppy/Lee Sin/Orianna/Ezreal/Lulu"],
    red: ["COP", "Gnar/Maokai/Taliyah/Lucian/Nami"],
    lanes: { top: [S(120)], mid: [S(130)], bot: [S(170), W(310, "NOR")] },
  },

  // ---- Near misses the reference search must not return ----
  {
    // The opposing support is Pyke, not Nami.
    n: 13, series: 8, game: 1, league: "harbor", patch: "26.19",
    blue: ["LAN", "Camille/Viego/Ahri/Ezreal/Lulu"],
    red: ["COP", "Gnar/Maokai/Syndra/Lucian/Pyke"],
    lanes: { top: [S(120)], mid: [S(130)], bot: [S(170), D(230, "COP")] },
  },
  {
    // The exact matchup, but in the other league.
    n: 14, series: 9, game: 1, league: "summit", patch: "26.19",
    blue: ["FOX", "Camille/Sejuani/Ahri/Ezreal/Lulu"],
    red: ["OWL", "Gnar/Nidalee/Taliyah/Lucian/Nami"],
    lanes: { top: [S(120)], mid: [S(130)], bot: [S(170), D(210, "OWL")] },
  },
  {
    // The exact matchup, but the game never finished.
    n: 15, series: 10, game: 1, league: "harbor", patch: "26.20", status: "unfinished",
    blue: ["DEL", "Camille/Sejuani/Ahri/Ezreal/Lulu"],
    red: ["COP", "Gnar/Maokai/Taliyah/Lucian/Nami"],
    lanes: { top: [S(120)], mid: [S(130)], bot: [S(170), D(200, "COP")] },
  },
  {
    // The Hawks themselves play Ezreal + Lulu here; this is not a game "of other teams".
    n: 16, series: 11, game: 1, league: "harbor", patch: "26.18",
    blue: ["HAW", "Gnar/Vi/Taliyah/Ezreal/Lulu"],
    red: ["COP", "Fiora/Maokai/Syndra/Lucian/Nami"],
    lanes: { top: [S(120)], mid: [S(130)], bot: [S(170), D(215, "COP")] },
  },
  {
    // The exact matchup, but from the season before the default patch range.
    n: 17, series: 12, game: 1, league: "harbor", patch: "25.23",
    blue: ["DEL", "Camille/Sejuani/Ahri/Ezreal/Lulu"],
    red: ["NOR", "Gnar/Lee Sin/Taliyah/Lucian/Nami"],
    lanes: { top: [S(120)], mid: [S(130)], bot: [S(170), D(205, "NOR")] },
  },

  // ---- Summit League ----
  {
    n: 18, series: 13, game: 1, league: "summit", patch: "26.19",
    blue: ["FOX", "Aatrox/Hecarim/Azir/Jinx/Thresh"],
    red: ["KES", "Ornn/Vi/Syndra/Kai'Sa/Nautilus"],
  },
  {
    n: 19, series: 14, game: 1, league: "summit", patch: "26.20",
    blue: ["OWL", "Gnar/Vi/Taliyah/Lucian/Nami"],
    red: ["KES", "Jax/Sejuani/Ahri/Ezreal/Braum"],
  },
];

export const fixtureGames: GameRecord[] = specs.map(buildGame);
