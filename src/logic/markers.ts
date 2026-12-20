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
  /** The player's name is drawn under the portrait, so the marker asks for the label spacing. Default: true. */
  labelled?: boolean;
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
/** The note under the map: 8 px from the bottom and one line (28 px) high. It wraps to more lines on a narrow map, see `Overlay`. */
const BOTTOM_OVERLAY = 38;
/** When the map is zoomed a second line sits above the note: 44 px from the bottom and one line high. */
const ZOOMED_BOTTOM_OVERLAY = 74;
/** Room left around a portrait and its label (a highlighted marker is drawn a quarter larger). */
const GUTTER = 8;

/** How far the key and the clock reach down from the top of the map, and the notes up from its bottom, as drawn, in pixels. */
export interface Overlay {
  top: number;
  bottom: number;
}

/**
 * Where a portrait and its label may be centred so that none of it leaves the map or hides under the key, the clock
 * and the notes the map draws over its edges. `mapWidth` is the map's width in pixels. `overlay` is what the page
 * measured of those edges (the notes take two or three lines on a narrow map); without it one line is assumed.
 */
export function markerBounds(mapWidth: number, zoomed = false, overlay?: Overlay): MarkerBounds {
  const width = Math.max(mapWidth, 1);
  const share = (pixels: number, most: number) => Math.min(pixels / width, most);
  const top = Math.max(overlay?.top ?? 0, TOP_OVERLAY);
  const bottom = Math.max(overlay?.bottom ?? 0, zoomed ? ZOOMED_BOTTOM_OVERLAY : BOTTOM_OVERLAY);
  return {
    left: share(LABEL_HALF_WIDTH + GUTTER, 0.2),
    right: share(LABEL_HALF_WIDTH + GUTTER, 0.2),
    top: share(top + MARKER_HALF_HEIGHT + GUTTER, 0.28),
    bottom: share(bottom + MARKER_HALF_HEIGHT + GUTTER, 0.36),
  };
}

/** How far apart two markers' centres must be, across and down, in map units. */
export interface MarkerSpacing {
  x: number;
  y: number;
}

/** Two labels side by side take about this much between their centres (the average label is 60 px wide, the longest about 105). */
const LABEL_PAIR_WIDTH = 84;
/** A portrait (up to 46), the gap and its label (18) stand one above the other. */
const MARKER_HEIGHT = 64;
/** Below this map width the stylesheet hides the labels (but the jungler's and a highlighted player's). */
export const LABELS_FROM_WIDTH = 480;

/** Whether the player's name needs label spacing under the portrait. */
export function isMarkerLabelled(mapWidth: number, jungler: boolean, highlighted: boolean): boolean {
  return mapWidth >= LABELS_FROM_WIDTH || jungler || highlighted;
}

/**
 * The spacing that keeps a label from being covered by the next marker's portrait or label: a label is wider than its
 * portrait, and a portrait with its label is taller than a portrait. It applies to a pair when either marker is `labelled`.
 */
export function markerSpacing(mapWidth: number, gap = 0.085): MarkerSpacing {
  const width = Math.max(mapWidth, 1);
  return { x: Math.min(Math.max(LABEL_PAIR_WIDTH / width, gap), 0.2), y: Math.min(Math.max(MARKER_HEIGHT / width, gap), 0.14) };
}

/**
 * `gap` is the smallest distance between two portraits, in map units (a portrait's width over the map's width).
 * `bounds` keeps the portraits, and so their labels, inside the map; a player recorded outside it is drawn at its edge,
 * with the dot and the line left at the recorded point. `spacing` asks for more room across and down than `gap` between
 * markers that are drawn with a label (see `markerSpacing`); it is the same as `gap` by default.
 */
export function spreadMarkers(
  markers: readonly MarkerInput[],
  gap = 0.085,
  bounds: MarkerBounds = DEFAULT_BOUNDS,
  spacing: MarkerSpacing = { x: gap, y: gap },
): MarkerPlacement[] {
  const clampX = (value: number) => Math.min(1 - bounds.right, Math.max(bounds.left, value));
  const clampY = (value: number) => Math.min(1 - bounds.top, Math.max(bounds.bottom, value));
  const placed = markers.map((marker) => ({ ...marker, displayX: clampX(marker.x), displayY: clampY(marker.y), moved: false }));
  for (let pass = 0; pass < 60; pass += 1) {
    let touching = false;
    for (let i = 0; i < placed.length; i += 1) {
      for (let j = i + 1; j < placed.length; j += 1) {
        const a = placed[i]!;
        const b = placed[j]!;
        // Distances are measured in units of the spacing, across and down, so that "touching" is an ellipse when a label needs more room across.
        const roomy = (a.labelled ?? true) || (b.labelled ?? true);
        const room = roomy ? spacing : { x: gap, y: gap };
        let dx = (b.displayX - a.displayX) / room.x;
        let dy = (b.displayY - a.displayY) / room.y;
        let distance = Math.hypot(dx, dy);
        if (distance >= 1) continue;
        touching = true;
        const apart = distance;
        if (distance < 1e-6) {
          // The same point: fan out in a direction that depends only on the pair, so the result is always the same.
          const angle = ((i * 7 + j * 13) % 12) * (Math.PI / 6);
          dx = Math.cos(angle);
          dy = Math.sin(angle);
          distance = 1;
        }
        const push = (1 - apart) / 2 + 0.002 / Math.min(room.x, room.y);
        const ux = (dx / distance) * push * room.x;
        const uy = (dy / distance) * push * room.y;
        a.displayX = clampX(a.displayX - ux);
        a.displayY = clampY(a.displayY - uy);
        b.displayX = clampX(b.displayX + ux);
        b.displayY = clampY(b.displayY + uy);
      }
    }
    if (!touching) break;
  }
  return placed.map((marker) => ({
    ...marker,
    moved: Math.hypot(marker.displayX - marker.x, marker.displayY - marker.y) > 0.004,
  }));
}
