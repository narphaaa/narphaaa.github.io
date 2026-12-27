import { Room, GX, GY, CELLS, disc, stroke, stepAside } from './solver.js';
import { Camera, draw, AIM } from './view.js';
import { encode, decode } from './codec.js';

const $ = id => document.getElementById(id);
const canvas = $('room'), g = canvas.getContext('2d');
const slider = $('radios'), count = $('count'), what = $('what'), clear = $('clear'), copy = $('copy'), sign = $('sign');
const FACE = '"Atkinson Hyperlegible Next"', WORD = canvas.dataset.word;
const SAYS = {
  word: what?.textContent,
  sent: 'Someone drew this, and the radios around the edge are working out what it is.',
  empty: 'The room is empty, so every signal gets through.',
};
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const colour = getComputedStyle(document.documentElement).getPropertyValue('--link').trim();

const room = new Room(slider ? +slider.value : 72), camera = new Camera();
const word = new Float32Array(CELLS), drawn = new Float32Array(CELLS), stuff = new Float32Array(CELLS), actual = new Float32Array(CELLS);
let showWord = true, person = null, pen = null;

/* ---- the loop: runs while something is changing, then stops ---- */

const SETTLE = 700, INTRO = 2800;   // solver steps after a change, and the opening move in ms
let left = 0, opening = true, began = 0, before = 0, stale = true, frame = 0;

const wake = () => { frame ||= requestAnimationFrame(tick); };

function tick(now) {
  frame = 0;
  began ||= now;
  const dt = Math.min(50, before ? now - before : 16);
  before = now;
  const age = calm.matches ? 1 : Math.min(1, (now - began) / INTRO);
  if (left > 0) {
    // Slow at first so you can watch it work, then as fast as is useful.
    let n = Math.max(1, Math.round(dt / 1000 * (opening ? 60 + 300 * age * age : 360)));
    if (opening && calm.matches) n = left;
    n = Math.min(n, left);
    for (let i = 0; i < n; i++) room.step();
    left -= n; stale = true;
  }
  if (age === 1) opening = false;
  aim(age);
  if (stale) { draw(g, camera, room, person, colour, canvas.width / canvas.clientWidth); stale = false; }
  if (left > 0 || age < 1) wake(); else before = 0;
}

// Tips up from flat as the page opens, then turns a little as you scroll.
function aim(age) {
  const e = 1 - (1 - age) ** 4, s = calm.matches ? 0 : Math.min(1, Math.max(0, scrollY / 500));
  const yaw = (canvas.clientWidth < 480 ? 0.12 : 0.2) * e + 0.4 * s, pitch = 1.5 - 0.58 * e - 0.3 * s;
  if (Math.abs(yaw - camera.yaw) + Math.abs(pitch - camera.pitch) < 1e-5) return;
  camera.yaw = yaw; camera.pitch = pitch; stale = true;
}

function changed() {
  for (let k = 0; k < CELLS; k++) stuff[k] = Math.max(showWord ? word[k] : 0, drawn[k]);
  if (person && !pen) { stepAside(stuff, actual, person[0], person[1]); disc(actual, person[0], person[1], 2.2); }
  else actual.set(stuff);
  room.measure(actual);
  left = SETTLE; stale = true;
  wake();
}

/* ---- what's in the room ---- */

const isDrawn = () => drawn.some(v => v >= 0.5);

function describe(says) {
  if (says && what) what.textContent = says;
  if (!clear) return;
  const any = isDrawn();
  clear.textContent = showWord || any ? 'Clear the room' : 'Put my name back';
  copy.hidden = sign.hidden = !any;
  copy.textContent = 'Copy a link to it';
  if (any) sign.href = signLink();
}

function forget() { if (location.hash) history.replaceState(null, '', location.pathname + location.search); }

function load(code, says) {
  const drawing = decode(code);
  if (!drawing) return false;
  drawn.set(drawing); showWord = false; person = pen = null;
  describe(says); changed();
  return true;
}

function signLink() {
  const body = `Leave this as it is and press "Create". It shows up on the site once Nathan has had a look.\n\ndrawing: ${encode(stuffNow())}\n`;
  return `${sign.dataset.issues}/new?${new URLSearchParams({ title: 'Guestbook drawing', body })}`;
}

function stuffNow() { return stuff.map((_, k) => Math.max(showWord ? word[k] : 0, drawn[k])); }

const fromHash = () => { const m = /^#d=(.+)$/.exec(location.hash); return m ? load(m[1], SAYS.sent) : false; };

/* ---- pointer and keys ---- */

const PEN = 1.7;
const inside = p => p[0] > -1 && p[1] > -1 && p[0] < GX + 1 && p[1] < GY + 1;

function where(e) {
  const box = canvas.getBoundingClientRect(), k = canvas.width / box.width;
  return camera.unproject((e.clientX - box.left) * k, (e.clientY - box.top) * k, AIM);
}
function putDown(from, to) { stroke(drawn, from, to, PEN); }
function lift() { if (!pen) return; pen = null; forget(); describe(); }

canvas.addEventListener('pointerdown', e => {
  if (e.button || !e.isPrimary) return;
  const p = where(e);
  if (!inside(p)) return;
  canvas.setPointerCapture(e.pointerId);
  putDown(p, p); pen = person = p;
  changed();
});
canvas.addEventListener('pointermove', e => {
  if (!e.isPrimary) return;
  const p = where(e);
  if (pen) { putDown(pen, p); pen = p; }
  if (!inside(p) && !person) return;
  person = inside(p) ? p : null;
  changed();
});
canvas.addEventListener('pointerup', e => { if (!e.isPrimary) return; lift(); if (e.pointerType !== 'mouse') person = null; changed(); });
canvas.addEventListener('pointercancel', () => { lift(); person = null; changed(); });
canvas.addEventListener('pointerleave', () => { if (pen || !person) return; person = null; changed(); });

const KEYS = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] };
canvas.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const by = KEYS[e.key];
  if (!by && e.key !== ' ') return;
  e.preventDefault();
  person ||= [GX / 2, GY / 2];
  if (by) person = [Math.min(GX - 2, Math.max(2, person[0] + by[0])), Math.min(GY - 2, Math.max(2, person[1] + by[1]))];
  else { putDown(person, person); forget(); describe(); }
  changed();
});
canvas.addEventListener('blur', () => { if (!person) return; person = null; changed(); });

/* ---- controls (the 404 page has none) ---- */

slider?.addEventListener('input', () => { count.textContent = `${slider.value} radios`; room.setRadios(+slider.value); changed(); });

clear?.addEventListener('click', () => {
  const empty = !showWord && !isDrawn();
  drawn.fill(0); showWord = empty; forget();
  describe(empty ? SAYS.word : SAYS.empty); changed();
});

copy?.addEventListener('click', async () => {
  history.replaceState(null, '', `#d=${encode(stuffNow())}`);
  try { await navigator.clipboard.writeText(location.href); copy.textContent = 'Copied'; }
  catch { copy.textContent = 'The link is in your address bar'; }
});

for (const b of document.querySelectorAll('[data-drawing]')) b.addEventListener('click', () => {
  forget();
  load(b.dataset.drawing, `${b.dataset.by} drew this, and the radios around the edge are working out what it is.`);
  canvas.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' });
});

/* ---- start ---- */

addEventListener('hashchange', fromHash);
addEventListener('scroll', wake, { passive: true });
calm.addEventListener('change', wake);
new ResizeObserver(() => {
  const ratio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(canvas.clientWidth * ratio);
  canvas.height = Math.round(canvas.clientHeight * ratio);
  stale = true; wake();
}).observe(canvas);

// Write the word into the grid with the page's own font, but don't wait forever for it.
await Promise.race([document.fonts.load(`800 30px ${FACE}`), new Promise(done => setTimeout(done, 1500))]).catch(() => {});
{
  const c = new OffscreenCanvas(GX, GY), t = c.getContext('2d', { willReadFrequently: true });
  const font = size => `800 ${size}px ${FACE}, sans-serif`;
  t.font = font(36);
  t.font = font(Math.min(36, 36 * (GX - 12) / t.measureText(WORD).width));
  t.textAlign = 'center';
  const m = t.measureText(WORD);
  t.fillText(WORD, GX / 2, GY / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  const { data } = t.getImageData(0, 0, GX, GY);
  for (let k = 0; k < CELLS; k++) word[k] = data[k * 4 + 3] / 255;
}
if (!fromHash()) changed();

// For poking at from the console, and for the browser tests.
window.room = {
  get solved() { return room.x.slice(); }, get actual() { return actual.slice(); },
  get radios() { return room.radios.length; }, get links() { return room.links.length; },
  get person() { return person; }, get camera() { return { yaw: camera.yaw, pitch: camera.pitch }; },
  get asleep() { return !frame; }, screen(x, y) { const p = camera.project(x, y, AIM), k = canvas.clientWidth / canvas.width; return [p[0] * k, p[1] * k]; },
};
