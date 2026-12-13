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
  return { low: Math.max(0, centre - half), high: Math.min(1, centre + half) };
}
