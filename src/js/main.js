import { Room, GX, GY, CELLS, disc, stroke, stepAside } from './solver.js';
import { Camera, draw, AIM } from './view.js';
import { encode, decode } from './codec.js';
import { shapes } from './shapes.js';
import './slides.js';
import './goin.js';
import './visits.js';

const $ = id => document.getElementById(id);
const canvas = $('room'), g = canvas.getContext('2d');
const slider = $('radios'), count = $('count'), what = $('what'), clear = $('clear'), copy = $('copy'), sign = $('sign'), say = $('say');
const FACE = '"Atkinson Hyperlegible Next"', WORD = canvas.dataset.word;
const SAYS = {
  word: what?.textContent,
  typed: "that's yours.",
  said: 'someone sent you this.',
  sent: 'someone drew this.',
  empty: "the room's empty.",
};
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const colour = getComputedStyle(document.documentElement).getPropertyValue('--link').trim();

const room = new Room(slider ? +slider.value : 72), camera = new Camera();
let word = new Float32Array(CELLS), preview = null;
const drawn = new Float32Array(CELLS), stuff = new Float32Array(CELLS), actual = new Float32Array(CELLS);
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
    // slow at first so you can watch it work, then as fast as is useful.
    let n = Math.max(1, Math.round(dt / 1000 * (opening ? 60 + 300 * age * age : 360)));
    if (opening && calm.matches) n = left;
    n = Math.min(n, left);
    for (let i = 0; i < n; i++) room.step();
    left -= n; stale = true;
  }
  if (age === 1) opening = false;
  aim(age);
  if (stale) { draw(g, camera, room, person, colour, canvas.width / canvas.clientWidth); drawSmall(); stale = false; }
  if (left > 0 || age < 1) wake(); else before = 0;
}

// tips up from flat as the page opens, then turns a little as you scroll.
function aim(age) {
  const e = 1 - (1 - age) ** 4, s = calm.matches ? 0 : Math.min(1, Math.max(0, scrollY / 500));
  const yaw = (canvas.clientWidth < 480 ? 0.12 : 0.2) * e + 0.4 * s, pitch = 1.5 - 0.58 * e - 0.3 * s;
  if (Math.abs(yaw - camera.yaw) + Math.abs(pitch - camera.pitch) < 1e-5) return;
  camera.yaw = yaw; camera.pitch = pitch; stale = true;
}

function changed() {
  stuff.set(preview ?? contents());
  if (person && !pen) { stepAside(stuff, actual, person[0], person[1]); disc(actual, person[0], person[1], 2.2); }
  else actual.set(stuff);
  room.measure(actual);
  left = SETTLE; stale = true;
  wake();
}

/* ---- what's in the room ---- */

const isDrawn = () => drawn.some(v => v >= 0.5);
const isTyped = () => showWord && !!say?.value.trim();
const contents = () => drawn.map((v, k) => Math.max(showWord ? word[k] : 0, v));

function paint(how) {
  const t = new OffscreenCanvas(GX, GY).getContext('2d', { willReadFrequently: true });
  how(t);
  const { data } = t.getImageData(0, 0, GX, GY);
  return Float32Array.from({ length: CELLS }, (_, k) => data[k * 4 + 3] / 255);
}

// as big as fits, with whatever ink it has in the middle.
const spell = text => paint(t => {
  const font = size => { t.font = `800 ${size}px ${FACE}, sans-serif`; return t.measureText(text); };
  t.textAlign = 'center';
  let size = 36, m = font(size);
  size *= Math.min(1, (GX - 12) / m.width, (GY - 4) / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent));
  m = font(size);
  t.fillText(text, GX / 2, GY / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
});

const LONGEST = 12;
const tidy = text => [...text.replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, LONGEST).join('');

function describe(says) {
  if (says && what) what.textContent = says;
  if (!clear) return;
  const any = isDrawn() || isTyped();
  clear.textContent = showWord || isDrawn() ? 'clear the room' : 'put my name back';
  copy.hidden = sign.hidden = !any;
  copy.textContent = 'copy link';
  if (any) sign.href = signLink();
}

function forget() { if (location.hash) history.replaceState(null, '', location.pathname + location.search); }

function load(code, says) {
  const drawing = decode(code);
  if (!drawing) return false;
  drawn.set(drawing); showWord = false; say.value = ''; person = pen = null;
  describe(says); changed();
  return true;
}

function signLink() {
  const body = `leave this as it is and press create. it goes on the site once i've had a look.\n\ndrawing: ${encode(contents())}\n`;
  return `${sign.dataset.issues}/new?${new URLSearchParams({ title: 'guestbook drawing', body })}`;
}

function show(text, says) {
  word = spell(text || WORD); showWord = true;
  describe(says); changed();
}

// #d= is a drawing and #say= is a word.
function fromHash() {
  const [, kind, value] = /^#(d|say)=(.+)$/.exec(location.hash) ?? [];
  if (!kind || !say) return false;
  if (kind === 'd') return load(value, SAYS.sent);
  let text;
  try { text = tidy(decodeURIComponent(value)); } catch { return false; }
  if (!text) return false;
  drawn.fill(0); say.value = text;
  show(text, SAYS.said);
  return true;
}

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
  drawn.fill(0); showWord = empty; say.value = ''; word = spell(WORD); forget();
  describe(empty ? SAYS.word : SAYS.empty); changed();
});

copy?.addEventListener('click', async () => {
  history.replaceState(null, '', isDrawn() ? `#d=${encode(contents())}` : `#say=${encodeURIComponent(tidy(say.value))}`);
  try { await navigator.clipboard.writeText(location.href); copy.textContent = 'copied'; }
  catch { copy.textContent = "it's in your address bar"; }
});

say?.addEventListener('input', () => { forget(); const text = tidy(say.value); show(text, text ? SAYS.typed : SAYS.word); });
say?.addEventListener('keydown', e => { if (e.key === 'Enter') say.blur(); });

// a small copy of the room, next to the project you're pointing at, for when the real one's scrolled away.
const small = document.createElement('canvas'), smallView = new Camera();
small.className = 'small'; small.hidden = true;
small.setAttribute('aria-hidden', 'true');
document.body.append(small);
smallView.yaw = 0.2; smallView.pitch = 0.92;

function drawSmall() {
  if (!small.hidden) draw(small.getContext('2d'), smallView, room, null, colour, small.width / small.clientWidth);
}

// puts it in the empty space on the right. false if there isn't enough.
function placeSmall(link) {
  const page = canvas.getBoundingClientRect(), at = link.getBoundingClientRect(), gap = 24;
  const width = Math.min(320, document.documentElement.clientWidth - page.right - 2 * gap), height = width / 2.35;
  if (width < 160) return false;
  const top = Math.min(innerHeight - height - 8, Math.max(8, at.top + at.height / 2 - height / 2));
  Object.assign(small.style, { left: `${page.right + gap + scrollX}px`, top: `${top + scrollY}px`, width: `${width}px`, height: `${height}px` });
  const ratio = Math.min(devicePixelRatio || 1, 2);
  small.width = Math.round(width * ratio); small.height = Math.round(height * ratio);
  return true;
}

// point at a project and the room turns into it. there's a short wait each way so passing over is free.
let soon = 0;
function look(link) {
  clearTimeout(soon);
  soon = setTimeout(() => {
    if (link && calm.matches) return;
    const { bottom, height } = canvas.getBoundingClientRect(), away = bottom < height * 0.6;
    small.hidden = !(link && away && placeSmall(link));
    preview = link && (!away || !small.hidden) ? paint(shapes[link.dataset.shape]) : null;
    changed();
  }, link ? 90 : 220);
}
for (const a of document.querySelectorAll('[data-shape]')) {
  a.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') look(a); });
  a.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') look(null); });
  a.addEventListener('focus', () => { if (a.matches(':focus-visible')) look(a); });
  a.addEventListener('blur', () => { if (preview) look(null); });
}

for (const b of document.querySelectorAll('[data-drawing]')) b.addEventListener('click', () => {
  forget();
  load(b.dataset.drawing, `${b.dataset.by} drew this.`);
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

// the words need the page's own font, but don't wait forever for it.
await Promise.race([document.fonts.load(`800 30px ${FACE}`), new Promise(done => setTimeout(done, 1500))]).catch(() => {});
word = spell(WORD);
if (!fromHash()) changed();

// for poking at from the console, and for the browser tests.
window.room = {
  get solved() { return room.x.slice(); }, get actual() { return actual.slice(); },
  get radios() { return room.radios.length; }, get links() { return room.links.length; },
  get person() { return person; }, get camera() { return { yaw: camera.yaw, pitch: camera.pitch }; },
  get asleep() { return !frame; }, screen(x, y) { const p = camera.project(x, y, AIM), k = canvas.clientWidth / canvas.width; return [p[0] * k, p[1] * k]; },
};
