/**
 * Players recorded close together would hide each other's portraits. This fans such markers apart for drawing only:
 * the recorded coordinates are kept as they are (and drawn as a small dot with a line to the portrait), and nothing is
 * ever placed where no player was recorded except this short displacement from a recorded point.
 */
export interface MarkerInput {
  id: string;
  /** Map coordinates, 0..1, origin bottom left, as recorded. */
  x: number;
  y: number;
}

export interface MarkerPlacement extends MarkerInput {
  /** Where the portrait is drawn, in the same coordinates. */
  displayX: number;
  displayY: number;
  moved: boolean;
}

const EDGE = 0.045;
const clamp = (value: number) => Math.min(1 - EDGE, Math.max(EDGE, value));

/** `gap` is the smallest distance between two portraits, in map units (a portrait's width over the map's width). */
export function spreadMarkers(markers: readonly MarkerInput[], gap = 0.085): MarkerPlacement[] {
  const placed = markers.map((marker) => ({ ...marker, displayX: marker.x, displayY: marker.y, moved: false }));
  for (let pass = 0; pass < 60; pass += 1) {
    let touching = false;
    for (let i = 0; i < placed.length; i += 1) {
      for (let j = i + 1; j < placed.length; j += 1) {
        const a = placed[i]!;
        const b = placed[j]!;
        let dx = b.displayX - a.displayX;
        let dy = b.displayY - a.displayY;
        let distance = Math.hypot(dx, dy);
        if (distance >= gap) continue;
        touching = true;
        if (distance < 1e-6) {
          // The same point: fan out in a direction that depends only on the pair, so the result is always the same.
          const angle = ((i * 7 + j * 13) % 12) * (Math.PI / 6);
          dx = Math.cos(angle);
          dy = Math.sin(angle);
          distance = 1;
        }
        const push = (gap - Math.hypot(b.displayX - a.displayX, b.displayY - a.displayY)) / 2 + 0.002;
        const ux = dx / distance;
        const uy = dy / distance;
        a.displayX = clamp(a.displayX - ux * push);
        a.displayY = clamp(a.displayY - uy * push);
        b.displayX = clamp(b.displayX + ux * push);
        b.displayY = clamp(b.displayY + uy * push);
      }
    }
    if (!touching) break;
  }
  return placed.map((marker) => ({
    ...marker,
    moved: Math.hypot(marker.displayX - marker.x, marker.displayY - marker.y) > 0.004,
  }));
}
