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

/** How far from each side of the map a portrait's centre may be drawn, as a share of the map's width (the map is square). */
export interface MarkerBounds {
  left: number;
  right: number;
  /** Measured from the top and from the bottom of the map, even though the coordinates themselves start at the bottom. */
  top: number;
  bottom: number;
}

const EDGE = 0.045;
/** Enough to keep a bare portrait inside the map. */
const DEFAULT_BOUNDS: MarkerBounds = { left: EDGE, right: EDGE, top: EDGE, bottom: EDGE };

// Sizes in pixels of what a marker is made of and of what the map draws over it (app.css: .marker, .map-key, .map-badge, .map-label, .map-zoom).
/** The portrait (up to 46), the gap and the label (about 20) stand around the recorded point; half of that height. */
const MARKER_HALF_HEIGHT = 34;
/** The widest label ("Nunu & Willump", "Aurelion Sol") is about 105 px wide; half of that and a little more. */
const LABEL_HALF_WIDTH = 56;
/** The key and the clock badge: 10 px from the top and up to 36 px high. */
const TOP_OVERLAY = 46;
/** The note under the map: 8 px from the bottom and up to 28 px high. */
const BOTTOM_OVERLAY = 38;
/** When the map is zoomed a second line sits above the note: 44 px from the bottom and up to 28 px high. */
const ZOOMED_BOTTOM_OVERLAY = 74;
const GUTTER = 4;

/**
 * Where a portrait and its label may be centred so that none of it leaves the map or hides under the key, the clock
 * and the notes the map draws over its edges. `mapWidth` is the map's width in pixels.
 */
export function markerBounds(mapWidth: number, zoomed = false): MarkerBounds {
  const width = Math.max(mapWidth, 1);
  const share = (pixels: number, most: number) => Math.min(pixels / width, most);
  return {
    left: share(LABEL_HALF_WIDTH + GUTTER, 0.2),
    right: share(LABEL_HALF_WIDTH + GUTTER, 0.2),
    top: share(TOP_OVERLAY + MARKER_HALF_HEIGHT + GUTTER, 0.26),
    bottom: share((zoomed ? ZOOMED_BOTTOM_OVERLAY : BOTTOM_OVERLAY) + MARKER_HALF_HEIGHT + GUTTER, zoomed ? 0.32 : 0.26),
  };
}

/**
 * `gap` is the smallest distance between two portraits, in map units (a portrait's width over the map's width).
 * `bounds` keeps the portraits, and so their labels, inside the map; a player recorded outside it is drawn at its edge,
 * with the dot and the line left at the recorded point.
 */
export function spreadMarkers(markers: readonly MarkerInput[], gap = 0.085, bounds: MarkerBounds = DEFAULT_BOUNDS): MarkerPlacement[] {
  const clampX = (value: number) => Math.min(1 - bounds.right, Math.max(bounds.left, value));
  const clampY = (value: number) => Math.min(1 - bounds.top, Math.max(bounds.bottom, value));
  const placed = markers.map((marker) => ({ ...marker, displayX: clampX(marker.x), displayY: clampY(marker.y), moved: false }));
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
        a.displayX = clampX(a.displayX - ux * push);
        a.displayY = clampY(a.displayY - uy * push);
        b.displayX = clampX(b.displayX + ux * push);
        b.displayY = clampY(b.displayY + uy * push);
      }
    }
    if (!touching) break;
  }
  return placed.map((marker) => ({
    ...marker,
    moved: Math.hypot(marker.displayX - marker.x, marker.displayY - marker.y) > 0.004,
  }));
}
