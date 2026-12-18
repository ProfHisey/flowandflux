/**
 * How far apart the two thermal fronts are DRAWN in the sudden-contact views.
 *
 * A real front reaches about 3.6 sqrt(alpha t), so the right front runs
 * sqrt(alphaR / alphaL) times as far as the left one. Between skin and copper
 * that is about 30, too wide to draw both on one screen. So the picture draws
 * the SQUARE ROOT of the real ratio (steel against skin: about 9 real, 3
 * drawn), pinned at 4 either way, and the canvas prints both numbers. The
 * ordering is always real; the size of the gap is compressed, and says so.
 */
export function touchFronts(alphaL: number, alphaR: number) {
  const real = Math.sqrt(alphaR / alphaL);
  const raw = Math.sqrt(real);
  const drawn = Math.min(4, Math.max(1 / 4, raw));
  return { real, drawn, pinned: drawn !== raw };
}

/** A front ratio as faster over slower, "9.0×" or "33×", whichever side
 *  is faster. */
export function fmtRatio(r: number): string {
  const v = r >= 1 ? r : 1 / r;
  return `${v >= 10 ? v.toFixed(0) : v.toFixed(1)}×`;
}
