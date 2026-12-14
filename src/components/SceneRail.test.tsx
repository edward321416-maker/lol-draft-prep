import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { fixtureGames } from "../data/fixtures/games.ts";
import { buildScenes } from "../logic/scenes.ts";
import { firstInvolvementSeconds, timeAxis } from "../logic/sceneFocus.ts";
import { judgeLane } from "../logic/judge.ts";
import { SceneRail } from "./SceneRail.tsx";

// The rail under the map, drawn to markup: its stops are where the game clock puts them, the first involvement is starred,
// and the time before the feed tracks movement is a band, not a guess. (No demo game starts tracking late, so the band is
// checked here and not in the browser.)
const reference = fixtureGames.find((game) => game.gameId === "VG-011")!;
const scenes = buildScenes(reference, "bot", "red", 600);
const first = firstInvolvementSeconds({ game: reference, opponentSide: "red", scope: "league", judgement: judgeLane(reference, "red", "bot", 600) });
const axis = timeAxis([...scenes.map((scene) => scene.event.t), ...(first !== null ? [first] : [])], 600)!;

function render(trackedFrom: number, index = 2) {
  return renderToStaticMarkup(
    <SceneRail scenes={scenes} index={index} axis={axis} first={first} trackedFrom={trackedFrom} windowSeconds={600} valueText="3:42 Tower dive" titleOf={() => "Scene"} onPick={() => undefined} />,
  );
}

/** The share along the rail that a `left` expression puts a stop at. */
const shareOf = (style: string) => Number(style.match(/\+ ([0-9.]+) \*/)![1]);

describe("the rail under the map", () => {
  it("puts each stop where the game clock puts it", () => {
    const html = render(0);
    const lefts = [...html.matchAll(/<li class="[^"]*" data-row="\d" style="left:([^"]+)"/g)].map((match) => shareOf(match[1]!));
    expect(lefts).toHaveLength(4);
    const times = scenes.map((scene) => scene.event.t);
    lefts.forEach((share, i) => expect(share).toBeCloseTo((times[i]! - axis.start) / (axis.end - axis.start), 5));
    // 3:05, 3:25, 3:42: 20 seconds then 17 seconds, drawn as 20 : 17.
    expect((lefts[1]! - lefts[0]!) / (lefts[2]! - lefts[1]!)).toBeCloseTo(20 / 17, 5);
  });

  it("marks the first involvement with a star and the open scene as pressed", () => {
    const html = render(0, 2);
    expect(html).toContain("★ 3:42");
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).toMatch(/class="engage current first"/);
  });

  it("says which stretch it draws and that the gaps are to scale", () => {
    const html = render(0);
    expect(html).toContain("Only the stretch with scenes is drawn: 2:45–4:30 of 10:00. The gaps are to scale.");
    expect(html).toContain('type="range"');
    expect(html).toContain(`min="${axis.start}"`);
    expect(html).toContain(`max="${axis.end}"`);
    expect(html).toContain('value="222"');
    expect(html).toContain('aria-valuetext="3:42 Tower dive"');
  });

  it("draws the time before the feed tracks movement as a band, only over the stretch it covers", () => {
    // Movement is tracked from 3:20 (200 s): the band runs from the start of the rail to that second.
    const html = render(200);
    const band = html.match(/<span class="rail-gap" title="([^"]+)" style="left:([^;]+);width:([^"]+)"/);
    expect(band, "the band is drawn").not.toBeNull();
    expect(band![1]).toBe("0:00–3:20 · no tracked movement");
    expect(shareOf(band![2]!)).toBeCloseTo(0, 5);
    expect(Number(band![3]!.match(/calc\(([0-9.]+) \*/)![1])).toBeCloseTo((200 - axis.start) / (axis.end - axis.start), 5);
  });

  it("draws no band when the feed tracks movement from before the rail starts, or from the start", () => {
    expect(render(0)).not.toContain("rail-gap");
    expect(render(axis.start)).not.toContain("rail-gap");
    expect(render(120)).not.toContain("rail-gap");
  });

  it("covers the whole rail when tracking starts after it ends", () => {
    const html = render(500);
    const band = html.match(/<span class="rail-gap"[^>]*style="left:[^;]+;width:calc\(([0-9.]+) \*/);
    expect(Number(band![1])).toBeCloseTo(1, 5);
  });
});
