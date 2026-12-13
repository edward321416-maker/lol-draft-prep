/** A figure that stands on fewer games than this is shown muted and marked "few games". */
export const MIN_SAMPLE_GAMES = 5;

export interface ShareInterval {
  low: number;
  high: number;
}

/**
 * Wilson 95% interval for a share of `involved` out of `judged`. It behaves for small samples and for shares
 * near 0 or 1, which the plain normal interval does not. Null when nothing was judged.
 */
export function wilsonInterval(involved: number, judged: number): ShareInterval | null {
  if (judged <= 0) return null;
  const z = 1.959964;
  const p = involved / judged;
  const denominator = 1 + (z * z) / judged;
  const centre = (p + (z * z) / (2 * judged)) / denominator;
  const half = (z * Math.sqrt((p * (1 - p)) / judged + (z * z) / (4 * judged * judged))) / denominator;
  // Floating-point rounding must not move an exact endpoint (0 or 1) to 1e-16 away from it.
  const snap = (value: number) => (value < 1e-12 ? 0 : value > 1 - 1e-12 ? 1 : value);
  return { low: snap(Math.max(0, centre - half)), high: snap(Math.min(1, centre + half)) };
}
