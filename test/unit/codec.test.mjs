import test from 'node:test';
import assert from 'node:assert/strict';
import { encode, decode, rows, MAX_LENGTH } from '../../src/js/codec.js';
import { CELLS, GX } from '../../src/js/solver.js';
import { house, wave } from '../helpers.mjs';

const hard = d => d.map(v => (v >= 0.5 ? 1 : 0));

test('drawings survive a round trip and stay short', () => {
  for (const d of [house(), wave()]) {
    const code = encode(d);
    assert.match(code, /^[A-Za-z0-9_-]+$/);
    assert.ok(code.length < 500, `${code.length} characters`);
    assert.deepEqual(decode(code), hard(d));
  }
});

test('awkward grids survive too', () => {
  let seed = 7;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const cases = [
    new Float32Array(CELLS).fill(1),
    new Float32Array(CELLS).map((_, k) => +(k === 0)),
    new Float32Array(CELLS).map((_, k) => +(k === CELLS - 1)),
    new Float32Array(CELLS).map((_, k) => k & 1),
    ...Array.from({ length: 50 }, () => { const p = random(); return new Float32Array(CELLS).map(() => +(random() < p)); }),
  ];
  for (const d of cases) {
    const code = encode(d);
    assert.ok(code.length <= MAX_LENGTH, `${code.length} > ${MAX_LENGTH}`);
    assert.deepEqual(decode(code), d.includes(1) ? d : null);
  }
});

test('anything that is not a drawing is refused', () => {
  const good = encode(house());
  const bad = [undefined, null, 5, '', 'r', 'b', 'x' + good.slice(1), good.slice(0, -4), good + 'AAAA', 'r____', 'bAAAA', 'r' + 'A'.repeat(5000), '<script>', 'r<img>', good + '\n', encode(new Float32Array(CELLS))];
  for (const b of bad) assert.equal(decode(b), null, String(b).slice(0, 30));
});

test('thumbnail rows cover exactly the solid cells', () => {
  const d = hard(wave()), back = new Float32Array(CELLS);
  for (const [x, y, n] of rows(d)) { assert.ok(x + n <= GX); back.fill(1, y * GX + x, y * GX + x + n); }
  assert.deepEqual(back, d);
});
