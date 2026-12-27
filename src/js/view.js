// Draws the solved room as dots in 3D. How solid a cell is becomes its height.
import { GX, GY, CELLS } from './solver.js';

const TALL = 10, DISTANCE = 210;
export const AIM = TALL / 2;   // the height the pointer is taken to be at

export class Camera {
  yaw = 0; pitch = 1.5; scale = 1; ox = 0; oy = 0;

  // Fits the whole room into the canvas from the current angle.
  fit(width, height, margin) {
    this.sy = Math.sin(this.yaw); this.cy = Math.cos(this.yaw);
    this.sp = Math.sin(this.pitch); this.cp = Math.cos(this.pitch);
    this.scale = 1; this.ox = this.oy = 0;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const X of [0, GX]) for (const Y of [0, GY]) for (const H of [0, TALL]) {
      const p = this.project(X, Y, H);
      x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]);
    }
    this.scale = Math.min((width - 2 * margin) / (x1 - x0), (height - 2 * margin) / (y1 - y0));
    this.ox = width / 2 - (x0 + x1) / 2 * this.scale;
    this.oy = height / 2 - (y0 + y1) / 2 * this.scale;
  }

  // Room to screen. The third value is how many pixels one cell covers there.
  project(X, Y, H) {
    X -= GX / 2; Y -= GY / 2;
    const a = X * this.cy + Y * this.sy, b = Y * this.cy - X * this.sy;
    const f = DISTANCE / (DISTANCE - b * this.cp - H * this.sp) * this.scale;
    return [this.ox + a * f, this.oy + (b * this.sp - H * this.cp) * f, f];
  }

  // Screen to room, for a point known to be at height H.
  unproject(px, py, H) {
    const u = (px - this.ox) / this.scale / DISTANCE, v = (py - this.oy) / this.scale / DISTANCE;
    const b = (v * (DISTANCE - H * this.sp) + H * this.cp) / (this.sp + v * this.cp);
    const a = u * (DISTANCE - b * this.cp - H * this.sp);
    return [a * this.cy - b * this.sy + GX / 2, a * this.sy + b * this.cy + GY / 2];
  }
}

const tall = new Float32Array(CELLS);

export function draw(g, camera, room, person, colour, ratio) {
  const { width, height } = g.canvas;
  camera.fit(width, height, 6 * ratio);
  const dot = (X, Y, H, size) => {
    const p = camera.project(X, Y, H), w = size * p[2];
    g.fillRect(p[0] - w / 2, p[1] - w / 2, w, w);
  };
  // Settle nearly solid cells flat and nearly empty ones away, so letters get clean roofs.
  for (let k = 0; k < CELLS; k++) {
    const h = Math.min(1, Math.max(0, (room.x[k] - 0.1) / 0.55));
    tall[k] = h * h * (3 - 2 * h);
  }
  g.clearRect(0, 0, width, height);
  g.fillStyle = g.strokeStyle = colour;

  g.globalAlpha = 0.22;
  for (let Y = 2; Y < GY; Y += 4) for (let X = 2; X < GX; X += 4) dot(X, Y, 0, 0.3);

  if (person) {   // the links this person is blocking
    g.globalAlpha = 0.28; g.lineWidth = 0.75 * ratio; g.beginPath();
    for (const { a, b, ux, uy } of room.links) {
      if (Math.abs((person[0] - a.x) * uy - (person[1] - a.y) * ux) > 1.1) continue;
      const p = camera.project(a.x, a.y, TALL * 0.6), q = camera.project(b.x, b.y, TALL * 0.6);
      g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]);
    }
    g.stroke();
  }

  g.globalAlpha = 0.42;
  const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([u, v]) => v * camera.cy - u * camera.sy > 0);
  for (let q = 0; q < GY; q++) for (let c = 0; c < GX; c++) {
    const h = tall[q * GX + c];
    if (h < 0.12) continue;
    for (const [u, v] of sides) {
      const X = c + u, Y = q + v, next = X < 0 || Y < 0 || X >= GX || Y >= GY ? 0 : tall[Y * GX + X];
      if (h - next > 0.2) for (let z = next * TALL + 0.6; z < h * TALL - 0.6; z += 1.4) dot(c + 0.5 + u / 2, q + 0.5 + v / 2, z, 0.36);
    }
  }
  for (let q = 0; q < GY; q++) for (let c = 0; c < GX; c++) {
    const h = tall[q * GX + c];
    if (h < 0.06) continue;
    g.globalAlpha = 0.15 + 0.85 * h;
    dot(c + 0.5, q + 0.5, h * TALL, 0.7);
  }

  g.globalAlpha = 1;
  for (const { x, y } of room.radios) {
    for (let z = 0; z < TALL * 0.6; z += 1.2) dot(x, y, z, 0.3);
    dot(x, y, TALL * 0.6, 0.8);
  }
}
