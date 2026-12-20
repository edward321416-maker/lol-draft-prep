import { describe, expect, it } from "vitest";
import { markerBounds, spreadMarkers } from "./markers.ts";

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

describe("markerBounds and the labels", () => {
  const room = (width: number, zoomed = false) => {
    const bounds = markerBounds(width, zoomed);
    return { left: bounds.left * width, right: bounds.right * width, top: bounds.top * width, bottom: bounds.bottom * width };
  };

  it("leaves room for the widest label at the sides, and for the key, the clock and the notes above and below", () => {
    for (const width of [520, 640, 760, 960]) {
      const px = room(width);
      expect(px.left, `${width}: left`).toBeGreaterThanOrEqual(56);
      expect(px.right, `${width}: right`).toBeGreaterThanOrEqual(56);
      // The portrait and its label reach about 34 px above and below the recorded point; the key and clock take the top 46 px, the note the bottom 38.
      expect(px.top, `${width}: top`).toBeGreaterThanOrEqual(46 + 34);
      expect(px.bottom, `${width}: bottom`).toBeGreaterThanOrEqual(38 + 34);
    }
  });

  it("leaves more room under the markers while the zoom line is drawn above the note", () => {
    expect(markerBounds(640, true).bottom).toBeGreaterThan(markerBounds(640, false).bottom);
    expect(room(640, true).bottom).toBeGreaterThanOrEqual(74 + 34);
  });

  it("never takes more than the map allows, however small it is, and keeps a usable middle", () => {
    for (const width of [0, 1, 240, 320, 400]) {
      const bounds = markerBounds(width, true);
      expect(bounds.left + bounds.right).toBeLessThan(0.5);
      expect(bounds.top + bounds.bottom).toBeLessThan(0.7);
    }
  });

  it("draws a player recorded at an edge or a corner inside the room, with the recorded point kept", () => {
    const bounds = markerBounds(640);
    const input = [
      { id: "left", x: 0.01, y: 0.5 },
      { id: "right", x: 0.99, y: 0.5 },
      { id: "bottom", x: 0.5, y: 0.02 },
      { id: "top", x: 0.5, y: 0.985 },
      { id: "corner", x: 0.005, y: 0.99 },
    ];
    const placed = spreadMarkers(input, 0.085, bounds);
    for (const marker of placed) {
      expect(marker.displayX).toBeGreaterThanOrEqual(bounds.left - 1e-9);
      expect(marker.displayX).toBeLessThanOrEqual(1 - bounds.right + 1e-9);
      expect(marker.displayY).toBeGreaterThanOrEqual(bounds.bottom - 1e-9);
      expect(marker.displayY).toBeLessThanOrEqual(1 - bounds.top + 1e-9);
      const recorded = input.find((item) => item.id === marker.id)!;
      expect({ x: marker.x, y: marker.y }).toEqual({ x: recorded.x, y: recorded.y });
      expect(marker.moved, `${marker.id} is drawn away from where it was recorded`).toBe(true);
    }
  });

  it("keeps a crowd at an edge inside the room and apart", () => {
    const bounds = markerBounds(640, true);
    const crowd = Array.from({ length: 5 }, (_, i) => ({ id: `p${i}`, x: 0.02 + i * 0.005, y: 0.03 }));
    const placed = spreadMarkers(crowd, 0.085, bounds);
    for (const marker of placed) {
      expect(marker.displayX).toBeGreaterThanOrEqual(bounds.left - 1e-9);
      expect(marker.displayY).toBeGreaterThanOrEqual(bounds.bottom - 1e-9);
    }
    for (let i = 0; i < placed.length; i += 1) {
      for (let j = i + 1; j < placed.length; j += 1) expect(distance(placed[i]!, placed[j]!)).toBeGreaterThan(0.06);
    }
  });

  it("does not move a player recorded well inside the room", () => {
    const placed = spreadMarkers([{ id: "a", x: 0.5, y: 0.5 }], 0.085, markerBounds(640));
    expect(placed[0]).toMatchObject({ displayX: 0.5, displayY: 0.5, moved: false });
  });
});

