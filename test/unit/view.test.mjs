import test from 'node:test';
import assert from 'node:assert/strict';
import { Camera, AIM } from '../../src/js/view.js';
import { GX, GY } from '../../src/js/solver.js';

const angles = [[0, 1.5], [0.2, 0.92], [0.6, 0.62]];

test('the pointer lands where it looks like it does', () => {
  for (const [yaw, pitch] of angles) {
    const c = Object.assign(new Camera(), { yaw, pitch });
    c.fit(1700, 720, 12);
    for (const p of [[0, 0], [64, 18], [GX, GY], [10, 30]]) {
      const s = c.project(p[0], p[1], AIM), back = c.unproject(s[0], s[1], AIM);
      assert.ok(Math.hypot(back[0] - p[0], back[1] - p[1]) < 1e-6);
    }
  }
});

test('the whole room stays inside the canvas from every angle and size', () => {
  for (const [yaw, pitch] of angles) for (const [w, h] of [[1700, 720], [700, 280], [320, 130]]) {
    const c = Object.assign(new Camera(), { yaw, pitch });
    c.fit(w, h, 6);
    for (const X of [0, GX]) for (const Y of [0, GY]) for (const H of [0, 10]) {
      const [x, y] = c.project(X, Y, H);
      assert.ok(x > 5.9 && x < w - 5.9 && y > 5.9 && y < h - 5.9, `${x},${y} in ${w}x${h}`);
    }
  }
});
