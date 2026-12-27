import test from 'node:test';
import assert from 'node:assert/strict';
import { Room, placeRadios, trace, disc, stepAside, GX, GY, CELLS } from '../../src/js/solver.js';
import { house } from '../helpers.mjs';

const solve = (room, actual, steps = 400) => { room.measure(actual); for (let i = 0; i < steps; i++) room.step(); return room.x; };
const error = (a, b) => a.reduce((s, v, k) => s + Math.abs(v - b[k]), 0) / CELLS;

test('radios sit on the walls, evenly spread', () => {
  for (const n of [12, 36, 72]) {
    const radios = placeRadios(n);
    assert.equal(radios.length, n);
    for (const { x, y } of radios) {
      assert.ok(x >= 0 && x <= GX && y >= 0 && y <= GY);
      assert.ok(x === 0 || x === GX || y === 0 || y === GY);
    }
  }
});

test('a traced ray adds up to the full distance between its radios', () => {
  const room = new Room(72);
  for (let i = 0; i < room.links.length; i += 7) {
    let sum = 0;
    for (let k = room.start[i]; k < room.start[i + 1]; k++) sum += room.lengths[k];
    assert.ok(Math.abs(sum - room.links[i].length) < 0.01, `link ${i}: ${sum} vs ${room.links[i].length}`);
  }
});

test('a straight ray crosses each cell in its row once', () => {
  const seen = [];
  trace({ x: 0, y: 4.5 }, { x: GX, y: 4.5 }, (cell, length) => seen.push([cell, length]));
  assert.equal(seen.length, GX);
  seen.forEach(([cell, length], i) => { assert.equal(cell, 4 * GX + i); assert.ok(Math.abs(length - 1) < 1e-9); });
});

test('radios on the same wall are not linked', () => {
  for (const { a, b } of new Room(24).links) assert.notEqual(a.wall, b.wall);
});

test('an empty room solves to an empty room', () => {
  assert.equal(Math.max(...solve(new Room(72), new Float32Array(CELLS), 50)), 0);
});

test('someone standing in the room is found to within a cell', () => {
  for (const [px, py] of [[20, 10], [64, 18], [110, 27]]) {
    const actual = new Float32Array(CELLS);
    disc(actual, px, py, 2.2);
    const x = solve(new Room(72), actual);
    let sum = 0, cx = 0, cy = 0;
    x.forEach((v, k) => { sum += v; cx += v * (k % GX + 0.5); cy += v * (Math.floor(k / GX) + 0.5); });
    assert.ok(Math.hypot(cx / sum - px, cy / sum - py) < 1, `looked at ${px},${py}, found ${cx / sum},${cy / sum}`);
  }
});

test('a drawing is recovered, and fewer radios recover it worse', () => {
  const actual = house(), errors = [72, 36, 16].map(n => error(solve(new Room(n), actual), actual));
  assert.ok(errors[0] < 0.01, `72 radios: ${errors[0]}`);
  assert.ok(errors[0] < errors[1] && errors[1] < errors[2], errors.join(' '));
});

test('cells always stay between empty and solid', () => {
  const room = new Room(24);
  room.measure(house());
  for (let i = 0; i < 100; i++) { room.step(); assert.ok(room.x.every(v => v >= 0 && v <= 1)); }
});

test('changing the number of radios forgets what the old ones knew', () => {
  const actual = house(), room = new Room(72);
  solve(room, actual);
  room.setRadios(16);
  assert.deepEqual(solve(room, actual), solve(new Room(16), actual));
});

test('things move out of the way of a person, and nothing far away changes', () => {
  const from = new Float32Array(CELLS).fill(1), to = new Float32Array(CELLS);
  stepAside(from, to, 64, 18);
  assert.equal(to[18 * GX + 64], 0);
  assert.equal(to[18 * GX + 20], 1);
});
