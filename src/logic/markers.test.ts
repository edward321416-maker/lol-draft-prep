import { describe, expect, it } from "vitest";
import { spreadMarkers } from "./markers.ts";

const distance = (a: { displayX: number; displayY: number }, b: { displayX: number; displayY: number }) =>
  Math.hypot(a.displayX - b.displayX, a.displayY - b.displayY);

describe("spreadMarkers", () => {
  it("leaves markers that are far apart exactly where they were recorded", () => {
    const placed = spreadMarkers([
      { id: "a", x: 0.2, y: 0.2 },
      { id: "b", x: 0.7, y: 0.8 },
    ]);
    for (const marker of placed) {
      expect(marker.displayX).toBe(marker.x);
      expect(marker.displayY).toBe(marker.y);
      expect(marker.moved).toBe(false);
    }
  });

  it("pulls apart markers that would cover each other, to about the gap, and keeps their recorded coordinates", () => {
    const input = [
      { id: "a", x: 0.5, y: 0.5 },
      { id: "b", x: 0.51, y: 0.5 },
      { id: "c", x: 0.5, y: 0.51 },
      { id: "d", x: 0.5, y: 0.5 },
    ];
    const placed = spreadMarkers(input, 0.085);
    for (let i = 0; i < placed.length; i += 1) {
      expect({ x: placed[i]!.x, y: placed[i]!.y }).toEqual({ x: input[i]!.x, y: input[i]!.y });
      for (let j = i + 1; j < placed.length; j += 1) expect(distance(placed[i]!, placed[j]!)).toBeGreaterThanOrEqual(0.085 - 0.01);
    }
    expect(placed.some((marker) => marker.moved)).toBe(true);
  });

  it("is deterministic: the same input always gives the same drawing", () => {
    const input = [
      { id: "a", x: 0.3, y: 0.3 },
      { id: "b", x: 0.3, y: 0.3 },
    ];
    expect(spreadMarkers(input)).toEqual(spreadMarkers(input));
  });

  it("keeps the portraits inside the map", () => {
    const placed = spreadMarkers([
      { id: "a", x: 0.01, y: 0.01 },
      { id: "b", x: 0.02, y: 0.01 },
      { id: "c", x: 0.99, y: 0.99 },
      { id: "d", x: 0.98, y: 0.99 },
    ]);
    for (const marker of placed) {
      expect(marker.displayX).toBeGreaterThanOrEqual(0.04);
      expect(marker.displayX).toBeLessThanOrEqual(0.96);
      expect(marker.displayY).toBeGreaterThanOrEqual(0.04);
      expect(marker.displayY).toBeLessThanOrEqual(0.96);
    }
  });

  it("does not add or drop markers, and a single marker stays put", () => {
    expect(spreadMarkers([])).toEqual([]);
    const one = spreadMarkers([{ id: "a", x: 0.4, y: 0.6 }]);
    expect(one).toHaveLength(1);
    expect(one[0]).toMatchObject({ displayX: 0.4, displayY: 0.6, moved: false });
  });
});
