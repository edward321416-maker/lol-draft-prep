// Written by Junie.
import { describe, expect, it } from "vitest";
import { isMarkerLabelled, LABELS_FROM_WIDTH, markerBounds, markerSpacing, spreadMarkers } from "./markers.ts";

const distance = (a: { displayX: number; displayY: number }, b: { displayX: number; displayY: number }) =>
  Math.hypot(a.displayX - b.displayX, a.displayY - b.displayY);

describe("marker labels", () => {
  it("labels only the jungler and the highlighted player on a narrow map", () => {
    expect(isMarkerLabelled(LABELS_FROM_WIDTH - 1, false, false)).toBe(false);
    expect(isMarkerLabelled(LABELS_FROM_WIDTH - 1, true, false)).toBe(true);
    expect(isMarkerLabelled(LABELS_FROM_WIDTH - 1, false, true)).toBe(true);
    expect(isMarkerLabelled(LABELS_FROM_WIDTH - 1, true, true)).toBe(true);
  });

  it("labels every player at and above the wide-map threshold", () => {
    for (const width of [LABELS_FROM_WIDTH, LABELS_FROM_WIDTH + 1]) {
      for (const jungler of [false, true]) {
        for (const highlighted of [false, true]) expect(isMarkerLabelled(width, jungler, highlighted)).toBe(true);
      }
    }
  });
});

describe("spacing for a highlighted player", () => {
  const place = (width: number, highlight: string | null, x = 0.52) => {
    const players = [{ id: "a", x: 0.5, y: 0.5 }, { id: "b", x, y: 0.5 }];
    return spreadMarkers(
      players.map((player) => ({ ...player, labelled: isMarkerLabelled(width, false, player.id === highlight) })),
      0.085,
      markerBounds(width),
      markerSpacing(width),
    );
  };

  it("leaves more room between nearby players when one is highlighted on a narrow map", () => {
    const bare = place(400, null);
    const highlighted = place(400, "a");
    expect(distance(highlighted[0]!, highlighted[1]!)).toBeGreaterThan(distance(bare[0]!, bare[1]!));
    expect(distance(highlighted[0]!, highlighted[1]!)).toBeGreaterThanOrEqual(markerSpacing(400).x);
  });

  it("does not change positions when a player is highlighted on a wide map", () => {
    expect(place(480, "a")).toEqual(place(480, null));
  });

  it("keeps separated portraits in place when the highlight moves on a narrow map", () => {
    const positions = (highlight: string | null) => place(400, highlight, 0.8).map(({ displayX, displayY }) => ({ displayX, displayY }));
    expect(positions(null)).toEqual([{ displayX: 0.5, displayY: 0.5 }, { displayX: 0.8, displayY: 0.5 }]);
    expect(positions("a")).toEqual(positions(null));
    expect(positions("b")).toEqual(positions(null));
  });
});
