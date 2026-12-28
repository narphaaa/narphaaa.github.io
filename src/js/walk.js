// where the camera is when you go in a photo. goin.js draws it.
export const mix = (a, b, t) => a + (b - a) * t, clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v)), ease = t => t * t * (3 - 2 * t);
const LENS = 0.5, DEEPEST = 0.75;   // extra zoom to start with, and the closest you can get
export const ARRIVE = 0.68;         // where the opening stops

// where the camera is for a photo of this shape in a box of this shape. all in parts of the photo, 0 to 1.
// open: 0 is just the photo in its place on the page, 1 is full screen. walked: 0 to 1. look: -1 to 1 each way.
// to is where it walks to, and an optional third number is how far it's allowed to go, 1 being all the way.
export function camera({ photo, box, to, open, walked, look }) {
  const lens = 1 + LENS * open * (1 - walked), walk = DEEPEST * (to[2] ?? 1) * walked * open;
  const span = [Math.min(1, box / photo) / lens, Math.min(1, photo / box) / lens];
  const middle = span.map((s, k) => {
    const lo = s / 2, hi = 1 - s / 2, rest = mix(0.5, clamp(to[k], lo, hi), open);
    return clamp(rest + look[k] * open * 0.8 * (look[k] > 0 ? hi - rest : rest - lo), lo, hi);
  });
  // never far enough to see past the edge of the photo.
  const side = look.map((l, k) => l * walk * 0.55 * Math.min(to[k], 1 - to[k]));
  return { span, middle, to: to.slice(0, 2), side, walk };
}
