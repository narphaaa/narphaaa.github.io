import test from 'node:test';
import assert from 'node:assert/strict';
import { camera } from '../../src/js/walk.js';

const at = (over = {}) => camera({ photo: 0.75, box: 0.75, to: [0.4, 0.45], open: 1, walked: 0, look: [0, 0], ...over });
// where on the photo you see something, given where it is in the view (-0.5 to 0.5) and how close it is.
const seen = (c, q, close) => c.middle.map((m, k) => { const from = m + q[k] * c.span[k]; return from + ((c.to[k] - from) * c.walk + c.side[k]) * close; });
const width = (c, close) => seen(c, [0.5, 0], close)[0] - seen(c, [-0.5, 0], close)[0];   // how much of the photo fits across. less means it looks bigger

test('it starts as exactly the photo on the page', () => {
  const c = at({ open: 0, walked: 1, look: [1, -1] });
  assert.deepEqual([c.span, c.middle, c.walk], [[1, 1], [0.5, 0.5], 0]);
  assert.ok(c.side.every(v => Math.abs(v) === 0));
});

test('walking in is a dolly zoom: close things grow while the background falls away', () => {
  const start = at(), end = at({ walked: 1 });
  assert.ok(width(end, 0) > width(start, 0) * 1.3, 'the background shrinks');
  assert.ok(width(end, 1) < width(start, 1) * 0.5, 'close things grow');
  const sizes = Array.from({ length: 101 }, (_, i) => width(end, i / 100) / width(start, i / 100));
  assert.ok(sizes.some(s => Math.abs(s - 1) < 0.02), 'and something in between stays the same size');
});

test('looking around moves close things more than far ones', () => {
  const left = at({ walked: 0.7, look: [-1, 0] }), right = at({ walked: 0.7, look: [1, 0] });
  const moved = close => seen(right, [0, 0], close)[0] - seen(left, [0, 0], close)[0];
  assert.notEqual(moved(0).toFixed(2), moved(1).toFixed(2));
});

test('it never sees past the edge of the photo', () => {
  for (const box of [0.4, 0.75, 1.6, 3.5]) for (const to of [[0.5, 0.5], [0.1, 0.9], [0.68, 0.64, 0.5]]) for (const open of [0, 0.3, 1]) for (const walked of [0, 0.5, 1])
    for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) {
      const c = at({ box, to, open, walked, look: [x, y] });
      for (const q of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) for (const close of [0, 0.5, 1])
        for (const v of seen(c, q, close)) assert.ok(v > -1e-9 && v < 1 + 1e-9, JSON.stringify({ box, to, open, walked, x, y, close, v }));
    }
});

test('a photo can say how far in you can go', () => {
  assert.ok(at({ walked: 1, to: [0.4, 0.45, 0.5] }).walk < at({ walked: 1 }).walk);
});
