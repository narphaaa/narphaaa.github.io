import { CELLS, stroke } from '../src/js/solver.js';

export function house() {
  const d = new Float32Array(CELLS);
  for (const [a, b] of [[[40, 30], [40, 16]], [[40, 16], [55, 6]], [[55, 6], [70, 16]], [[70, 16], [70, 30]], [[70, 30], [40, 30]]]) stroke(d, a, b, 1.7);
  return d;
}
export function wave() {
  const d = new Float32Array(CELLS);
  for (let x = 10; x < 118; x++) stroke(d, [x, 18 + 9 * Math.sin(x / 7)], [x + 1, 18 + 9 * Math.sin((x + 1) / 7)], 1.7);
  return d;
}
