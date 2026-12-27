// Turns a drawing into a short string that fits in a link, and back.
//
//   r + base64url    run lengths, starting with a run of empty cells
//   b + base64url    one bit per cell, used when that is shorter
//
// Shared by the page (links) and the build (guestbook), so both agree on what is valid.
// decode() is given text from strangers: it returns null for anything that isn't exactly right.
import { CELLS, GX } from './solver.js';

export const MAX_LENGTH = 1 + Math.ceil(CELLS / 8 / 3) * 4;

function pack(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function unpack(text) {
  try { return Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0)); }
  catch { return null; }
}

export function encode(solid) {
  const runs = [], bits = new Uint8Array(CELLS / 8);
  let value = false, run = 0;
  const flush = () => { let n = run; while (n > 127) { runs.push(n & 127 | 128); n >>= 7; } runs.push(n); };
  for (let k = 0; k < CELLS; k++) {
    const on = solid[k] >= 0.5;
    if (on) bits[k >> 3] |= 1 << (k & 7);
    if (on !== value) { flush(); value = on; run = 0; }
    run++;
  }
  flush();
  return runs.length < bits.length ? 'r' + pack(runs) : 'b' + pack(bits);
}

export function decode(text) {
  if (typeof text !== 'string' || text.length > MAX_LENGTH || !/^[rb][A-Za-z0-9_-]+$/.test(text)) return null;
  const bytes = unpack(text.slice(1));
  if (!bytes) return null;
  const out = new Float32Array(CELLS);
  if (text[0] === 'b') {
    if (bytes.length !== CELLS / 8) return null;
    for (let k = 0; k < CELLS; k++) out[k] = bytes[k >> 3] >> (k & 7) & 1;
  } else {
    let k = 0, on = 0, run = 0, shift = 0;
    for (const b of bytes) {
      run |= (b & 127) << shift;
      if (b & 128) { shift += 7; if (shift > 14) return null; continue; }
      if (k + run > CELLS) return null;
      if (on) out.fill(1, k, k + run);
      k += run; on ^= 1; run = shift = 0;
    }
    if (k !== CELLS || shift) return null;
  }
  // One drawing, one spelling: refuse padding, junk on the end and so on.
  return out.includes(1) && encode(out) === text ? out : null;
}

// Rows of solid cells as [x, y, length], for drawing thumbnails.
export function rows(solid) {
  const out = [];
  for (let k = 0; k < CELLS; k++) {
    if (!solid[k]) continue;
    const x = k % GX;
    let n = 1;
    while (x + n < GX && solid[k + n]) n++;
    out.push([x, (k - x) / GX, n]);
    k += n - 1;
  }
  return out;
}
