// 2D radio tomography. no DOM in here, so it can be tested on its own.
//
// the room is a grid of GX by GY cells. radios sit around the walls and every pair on
// different walls is a link. a link is weakened by however much stuff it passes through:
//
//   y = W x      y: loss on each link, x: how solid each cell is, W: length of link i in cell k
//
// we know y and W and want x. see docs/how-the-room-works.md.

export const GX = 128, GY = 36, CELLS = GX * GY;

export function placeRadios(n) {
  const around = 2 * (GX + GY), out = [];
  for (let i = 0; i < n; i++) {
    let d = (i + 0.5) * around / n;
    if (d < GX) out.push({ x: d, y: 0, wall: 0 });
    else if ((d -= GX) < GY) out.push({ x: GX, y: d, wall: 1 });
    else if ((d -= GY) < GX) out.push({ x: GX - d, y: GY, wall: 2 });
    else out.push({ x: 0, y: GY - (d - GX), wall: 3 });
  }
  return out;
}

// Siddon's algorithm: cut the ray wherever it crosses a grid line, giving the exact length in each cell.
export function trace(a, b, visit) {
  const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy), cuts = [0, 1];
  if (dx) for (let k = Math.ceil(Math.min(a.x, b.x)); k <= Math.max(a.x, b.x); k++) cuts.push((k - a.x) / dx);
  if (dy) for (let k = Math.ceil(Math.min(a.y, b.y)); k <= Math.max(a.y, b.y); k++) cuts.push((k - a.y) / dy);
  cuts.sort((p, q) => p - q);
  for (let k = 1; k < cuts.length; k++) {
    const part = cuts[k] - cuts[k - 1];
    if (part < 1e-9) continue;
    const mid = (cuts[k] + cuts[k - 1]) / 2, cx = Math.floor(a.x + mid * dx), cy = Math.floor(a.y + mid * dy);
    if (cx >= 0 && cx < GX && cy >= 0 && cy < GY) visit(cy * GX + cx, part * length);
  }
}

export class Room {
  constructor(radios) {
    this.guess = new Float32Array(CELLS);
    this.setRadios(radios);
  }

  // starts from a blank picture. the old one would still fit the links that are left, so keeping it
  // would show an answer these radios could never have found by themselves.
  setRadios(n) {
    this.x = new Float32Array(CELLS);
    this.last = new Float32Array(CELLS);
    this.radios = placeRadios(n);
    this.links = [];
    const cells = [], lengths = [], start = [0];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = this.radios[i], b = this.radios[j];
      if (a.wall === b.wall) continue;
      trace(a, b, (cell, length) => { cells.push(cell); lengths.push(length); });
      const L = Math.hypot(b.x - a.x, b.y - a.y);
      this.links.push({ a, b, ux: (b.x - a.x) / L, uy: (b.y - a.y) / L, length: L });
      start.push(cells.length);
    }
    this.cells = Uint16Array.from(cells);
    this.lengths = Float32Array.from(lengths);
    this.start = Uint32Array.from(start);
    this.y = new Float32Array(this.links.length);
    this.rowInv = new Float32Array(this.links.length);
    this.colInv = new Float32Array(CELLS);
    for (let i = 0; i < this.links.length; i++) {
      let sum = 0;
      for (let k = start[i]; k < start[i + 1]; k++) { sum += lengths[k]; this.colInv[cells[k]] += lengths[k]; }
      this.rowInv[i] = sum ? 1 / sum : 0;
    }
    for (let k = 0; k < CELLS; k++) this.colInv[k] = this.colInv[k] ? 1 / this.colInv[k] : 0;
  }

  // the only place that sees what is really in the room.
  measure(actual) {
    const { cells, lengths, start, y } = this;
    for (let i = 0; i < y.length; i++) {
      let sum = 0;
      for (let k = start[i]; k < start[i + 1]; k++) sum += lengths[k] * actual[cells[k]];
      y[i] = sum;
    }
  }

  // one round of SIRT with momentum, keeping every cell between empty and solid.
  step() {
    const { cells, lengths, start, y, rowInv, colInv, x, last, guess } = this;
    for (let k = 0; k < CELLS; k++) { guess[k] = x[k] + 0.88 * (x[k] - last[k]); last[k] = x[k]; x[k] = 0; }
    for (let i = 0; i < y.length; i++) {
      const end = start[i + 1];
      let miss = y[i];
      for (let k = start[i]; k < end; k++) miss -= lengths[k] * guess[cells[k]];
      miss *= rowInv[i];
      for (let k = start[i]; k < end; k++) x[cells[k]] += lengths[k] * miss;
    }
    for (let k = 0; k < CELLS; k++) x[k] = Math.min(1, Math.max(0, guess[k] + x[k] * colInv[k]));
  }
}

// Soft-edged filled circle, never making a cell less solid than it was.
export function disc(into, cx, cy, radius) {
  const x0 = Math.max(0, Math.floor(cx - radius - 1)), x1 = Math.min(GX, cx + radius + 1);
  const y0 = Math.max(0, Math.floor(cy - radius - 1)), y1 = Math.min(GY, cy + radius + 1);
  for (let q = y0; q < y1; q++) for (let c = x0; c < x1; c++) {
    const v = Math.min(1, Math.max(0, radius + 0.5 - Math.hypot(c + 0.5 - cx, q + 0.5 - cy))), k = q * GX + c;
    if (v > into[k]) into[k] = v;
  }
}

export function stroke(into, [x0, y0], [x1, y1], radius) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0)) || 1;
  for (let i = 0; i <= n; i++) disc(into, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, radius);
}

// copies `from` into `to` with everything bent out of the way of someone standing at (px, py).
const NEAR = 5, FAR = 15;
export function stepAside(from, to, px, py) {
  const at = (c, q) => (c >= 0 && c < GX && q >= 0 && q < GY ? from[q * GX + c] : 0);
  for (let q = 0; q < GY; q++) for (let c = 0; c < GX; c++) {
    const k = q * GX + c, dx = c + 0.5 - px, dy = q + 0.5 - py, d = Math.hypot(dx, dy);
    if (d >= FAR) { to[k] = from[k]; continue; }
    if (d < NEAR) { to[k] = 0; continue; }
    const f = FAR * (d - NEAR) / (FAR - NEAR) / d, sx = px + dx * f - 0.5, sy = py + dy * f - 0.5;
    const i = Math.floor(sx), j = Math.floor(sy), u = sx - i, w = sy - j;
    to[k] = (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - w) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * w;
  }
}
