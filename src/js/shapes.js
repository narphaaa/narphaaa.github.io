// things the room turns into when you point at a project. each one draws on a 128 x 36 canvas,
// one pixel per cell. keep lines 3 or more wide or the radios can't make them out.

const ring = (t, x, y, r, w) => { t.lineWidth = w; t.beginPath(); t.arc(x, y, r, 0, 7); t.stroke(); };
const blob = (t, x, y, r) => { t.beginPath(); t.arc(x, y, r, 0, 7); t.fill(); };
const box = (t, x, y, w, h, line) => { t.lineWidth = line; t.strokeRect(x + line / 2, y + line / 2, w - line, h - line); };

export const shapes = {
  person(t) {
    blob(t, 64, 8, 5.5);
    t.beginPath(); t.roundRect(54, 16, 20, 18, [9, 9, 2, 2]); t.fill();
    t.lineWidth = 3.5;
    for (const r of [22, 34, 46]) for (const side of [0, Math.PI]) { t.beginPath(); t.arc(64, 18, r, side - 0.36, side + 0.36); t.stroke(); }
  },
  heartbeat(t) {
    t.lineWidth = 4; t.lineJoin = 'round'; t.beginPath();
    for (const [x, y] of [[8, 21], [34, 21], [40, 14], [46, 21], [54, 21], [62, 4], [71, 32], [78, 21], [88, 21], [95, 13], [102, 21], [120, 21]]) t.lineTo(x, y);
    t.stroke();
  },
  graph(t) {
    t.fillRect(24, 17, 80, 3); t.fillRect(62, 2, 3, 32);
    t.lineWidth = 4; t.beginPath();
    for (let x = -36; x <= 36; x++) { const u = x / 20, y = 18.5 - 11 * (u ** 3 - 2.2 * u) / 1.7; if (y > 1 && y < 35) t.lineTo(63.5 + x, y); }
    t.stroke();
  },
  gpu(t) {
    box(t, 22, 4, 84, 25, 3);
    for (const x of [44, 84]) { ring(t, x, 16.5, 8, 3); blob(t, x, 16.5, 2.6); }
    t.fillRect(16, 2, 3, 32);
    for (let x = 34; x < 78; x += 6) t.fillRect(x, 29, 4, 4);
  },
  windows(t) {
    box(t, 30, 2, 44, 24, 3); t.fillRect(30, 2, 44, 7);
    t.clearRect(52, 9, 48, 27);
    box(t, 54, 11, 44, 24, 3); t.fillRect(54, 11, 44, 7);
  },
  plug(t) {
    t.beginPath(); t.roundRect(50, 7, 22, 22, [10, 2, 2, 10]); t.fill();
    t.fillRect(72, 10, 13, 4); t.fillRect(72, 22, 13, 4);
    t.lineWidth = 4; t.beginPath(); t.moveTo(51, 18); t.bezierCurveTo(38, 18, 42, 31, 30, 31); t.bezierCurveTo(18, 31, 26, 12, 12, 12); t.stroke();
    box(t, 92, 4, 22, 28, 3); t.fillRect(98, 10, 9, 4); t.fillRect(98, 22, 9, 4);
  },
  keyboard(t) {
    for (let row = 0; row < 3; row++) for (let k = 0; k < 8; k++) t.fillRect(22 + k * 10 + row * 3, 1 + row * 9, 6, 6);
    t.fillRect(42, 28, 46, 6);
  },
};
