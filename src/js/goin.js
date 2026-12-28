// go in: a mountain photo fills the screen and the camera walks into it.
// each photo has a small picture of how close everything is, so the near stuff moves past you and the far stuff
// stays put, and another of what's behind the near stuff. scripts/depth.py makes them. walking forward while the lens gets wider is the dolly zoom.
import { camera, mix, clamp, ease, ARRIVE } from './walk.js';

const STEPS = 72;
const VERTEX = `#version 300 es
out vec2 q;
void main() { q = vec2(gl_VertexID & 1, gl_VertexID >> 1); gl_Position = vec4(q.x * 4. - 1., 1. - q.y * 4., 0, 1); q = q * 2. - .5; }`;

// follows each line of sight from close to far until it hits something. closeness is 1 right at the camera and 0 at the sky,
// and it's handy because where the line crosses the photo changes evenly with it.
const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D photo, depth, behind;
uniform vec2 middle, span, to, side;
uniform float walk, blur;
in vec2 q;
out vec4 colour;
float close(vec2 p, int layer) { return textureLod(depth, p, 0.)[layer]; }
vec2 hit(vec2 from, vec2 move, int layer) {
  float t = 1., miss = 1.;
  for (int i = 0; i < ${STEPS}; i++) {
    miss = t; t -= 1. / ${STEPS}.;
    if (close(from + move * t, layer) >= t) break;
  }
  for (int i = 0; i < 6; i++) { float mid = (t + miss) / 2.; if (close(from + move * mid, layer) >= mid) t = mid; else miss = mid; }
  return from + move * t;
}
void main() {
  vec2 from = middle + q * span, move = (to - from) * walk + side, step = normalize(move + 1e-6) * .008;
  vec2 p = hit(from, move, 0);
  // if that's the side of something close, the photo never saw what's there. look at the layer behind instead.
  if (close(p, 0) - close(p + step, 0) > .06) colour = vec4(textureLod(behind, hit(from, move, 1), 0.).rgb, 1);
  else colour = vec4(textureLod(photo, p, blur).rgb, 1);
}`;

const load = src => { const i = new Image(); i.src = src; return i.decode().then(() => i); };

function screen(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(program, s);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const at = Object.fromEntries(['photo', 'depth', 'behind', 'middle', 'span', 'to', 'side', 'walk', 'blur'].map(n => [n, gl.getUniformLocation(program, n)]));
  const textures = [0, 1, 2].map(() => gl.createTexture());
  gl.uniform1i(at.photo, 0); gl.uniform1i(at.depth, 1); gl.uniform1i(at.behind, 2);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  return {
    put(slot, image) {
      gl.activeTexture(gl.TEXTURE0 + slot); gl.bindTexture(gl.TEXTURE_2D, textures[slot]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, slot ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR);
      if (!slot) gl.generateMipmap(gl.TEXTURE_2D);
    },
    draw([x, y, w, h], view, wide) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.viewport(x, canvas.height - y - h, w, h);
      gl.enable(gl.SCISSOR_TEST); gl.scissor(x, canvas.height - y - h, w, h);
      for (const n of ['middle', 'span', 'to', 'side']) gl.uniform2fv(at[n], view[n]);
      gl.uniform1f(at.walk, view.walk);
      gl.uniform1f(at.blur, Math.max(0, Math.log2(view.span[0] * wide / w)));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.SCISSOR_TEST);
    },
  };
}

/* ---- the page ---- */

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const OPEN = 850, WALK = 2600, CLOSE = 650;   // ms
let dialog, canvas, gpu, hint, frame = 0, before = 0, now = null;
let sharp = 1, slow = 0;   // turned down if it can't keep up

function build() {
  dialog = document.createElement('dialog');
  dialog.className = 'inside';
  dialog.innerHTML = '<canvas></canvas><p></p><button type="button">go back</button>';
  document.body.append(dialog);
  canvas = dialog.querySelector('canvas'); hint = dialog.querySelector('p');
  gpu = screen(canvas);
  if (!gpu) { dialog.remove(); return false; }
  canvas.addEventListener('webglcontextlost', () => { gone(); dialog.remove(); dialog = null; });
  dialog.querySelector('button').addEventListener('click', leave);
  dialog.addEventListener('cancel', e => { e.preventDefault(); leave(); });
  dialog.addEventListener('close', gone);
  controls();
  return true;
}

const wake = () => { frame ||= requestAnimationFrame(tick); };

function tick(time) {
  frame = 0;
  if (!now) return;
  const dt = Math.min(50, before ? time - before : 16);
  // the slower it is, the sooner this kicks in.
  if (before) slow = Math.max(0, slow + (time - before > 30 ? (time - before) / 30 : -1));
  if (slow > 6 && sharp > 0.5) { sharp = Math.max(0.5, sharp * 0.75); slow = 0; size(); }
  before = time;
  let moving = false;
  if (now.leaving) {
    now.open = Math.max(0, now.open - dt / CLOSE);
    if (!now.open) { draw(); dialog.close(); return; }
    moving = true;
  } else if (now.open < 1) { now.open = Math.min(1, now.open + dt / OPEN); moving = true; }
  if (now.intro < 1 && !now.leaving) {
    now.intro = Math.min(1, now.intro + dt / WALK);
    now.want = now.walked = ARRIVE * ease(now.intro); moving = true;
  }
  const follow = 1 - Math.exp(-dt / 130), near = (from, to) => Math.abs(to - from) < 5e-4 ? to : mix(from, to, follow);
  const old = [now.walked, ...now.look];
  now.walked = near(now.walked, now.want); now.look = now.look.map((l, k) => near(l, now.aim[k]));
  draw();
  if (moving || old.some((v, k) => v !== [now.walked, ...now.look][k])) wake(); else before = 0;
}

function draw() {
  const ratio = canvas.width / innerWidth, open = ease(now.open), home = now.img.getBoundingClientRect();
  const box = [mix(home.left, 0, open), mix(home.top, 0, open), mix(home.width, innerWidth, open), mix(home.height, innerHeight, open)].map(v => Math.round(v * ratio));
  gpu.draw(box, camera({ photo: now.shape, box: box[2] / box[3], to: now.to, open, walked: now.walked, look: now.look }), now.wide);
}

function size() {
  // plenty sharp, without cooking a phone.
  const ratio = sharp * Math.min(devicePixelRatio || 1, 2, Math.max(1, Math.sqrt(3e6 / (innerWidth * innerHeight))));
  canvas.width = Math.round(innerWidth * ratio); canvas.height = Math.round(innerHeight * ratio);
}
function resize() { if (now) { size(); draw(); wake(); } }

const HINTS = { mouse: 'move to look around, scroll to go further in', touch: 'drag to look around, pinch to go further in', keys: 'arrow keys to look around, + and - to move' };

async function enter(img, how) {
  if (now || (!dialog && !build())) return;
  const mine = now = { img, to: img.dataset.in.split(' ').map(Number), shape: img.naturalWidth / img.naturalHeight, wide: img.naturalWidth, open: 0, intro: 0, walked: 0, want: 0, look: [0, 0], aim: [0, 0], leaving: false };
  try {
    const file = img.getAttribute('src').split('/').pop();
    const [depth, behind] = await Promise.all([load(`/photos/depth/${file}`), load(`/photos/behind/${file}`), img.decode()]);
    if (now !== mine) return;
    gpu.put(0, img); gpu.put(1, depth); gpu.put(2, behind);
  } catch { now = null; return; }
  mine.shape = img.naturalWidth / img.naturalHeight; mine.wide = img.naturalWidth;
  if (calm.matches) { mine.open = mine.intro = 1; mine.walked = mine.want = ARRIVE / 2; }
  hint.textContent = HINTS[how];
  dialog.showModal();
  dialog.setAttribute('aria-label', img.alt);
  before = 0; resize();
  // the page's photo is small. swap in the sharp one when it gets here.
  if (img.dataset.big) load(img.dataset.big).then(big => { if (now === mine) { gpu.put(0, big); mine.wide = big.naturalWidth; wake(); } }, () => {});
}

function leave() {
  if (!now || now.leaving) return;
  if (calm.matches) { dialog.close(); return; }
  now.leaving = true; now.aim = [0, 0]; dialog.classList.add('leaving'); wake();
}
function gone() { cancelAnimationFrame(frame); frame = 0; now = null; dialog.classList.remove('leaving'); }

function controls() {
  const fingers = new Map();
  let moved = 0, gap = 0;
  const go = by => { if (!now || now.leaving) return; now.intro = 1; now.want = clamp(now.want + by, 0, 1); wake(); };
  const aim = (x, y) => { if (!now || now.leaving) return; now.aim = [clamp(x, -1, 1), clamp(y, -1, 1)]; wake(); };
  const spread = () => { const [a, b] = fingers.values(); return Math.hypot(a[0] - b[0], a[1] - b[1]); };

  canvas.addEventListener('pointerdown', e => { if (!fingers.size) moved = 0; fingers.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId); if (fingers.size === 2) gap = spread(); });
  canvas.addEventListener('pointermove', e => {
    if (!now) return;
    const was = fingers.get(e.pointerId);
    if (e.pointerType === 'mouse') { if (!calm.matches) aim(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1); }
    else if (was && fingers.size === 1) aim(now.aim[0] - (e.clientX - was[0]) / innerWidth * 2.5, now.aim[1] - (e.clientY - was[1]) / innerHeight * 2.5);
    if (!was) return;
    moved += Math.hypot(e.clientX - was[0], e.clientY - was[1]);
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) { const g = spread(); go((g - gap) / Math.min(innerWidth, innerHeight)); gap = g; moved += 99; }
  });
  canvas.addEventListener('pointerup', e => { fingers.delete(e.pointerId); if (!fingers.size && moved < 8) leave(); });
  canvas.addEventListener('pointercancel', e => { fingers.delete(e.pointerId); });
  dialog.addEventListener('wheel', e => { e.preventDefault(); go(-e.deltaY * (e.deltaMode ? 30 : 1) * (e.ctrlKey ? 5 : 1) / 1400); }, { passive: false });
  dialog.addEventListener('keydown', e => {
    if (!now) return;
    const side = { ArrowLeft: [-0.25, 0], ArrowRight: [0.25, 0], ArrowUp: [0, -0.25], ArrowDown: [0, 0.25] }[e.key], by = { '+': 0.12, '=': 0.12, '-': -0.12 }[e.key];
    if (!side && !by || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    if (side) aim(now.aim[0] + side[0], now.aim[1] + side[1]); else go(by);
  });
  addEventListener('resize', resize);
}

if (globalThis.WebGL2RenderingContext) for (const figure of document.querySelectorAll('.climbed figure')) {
  const track = figure.querySelector('.track'), button = figure.querySelector('.in');
  if (!button) continue;
  const showing = () => track.children[Math.round(track.scrollLeft / track.clientWidth)];
  const offer = () => { button.hidden = !showing().dataset.in; };
  button.closest('.bar').hidden = false;
  offer();
  track.addEventListener('scroll', offer, { passive: true });
  button.addEventListener('click', e => enter(showing(), e.pointerType === 'mouse' || e.pointerType === 'touch' ? e.pointerType : e.detail ? 'mouse' : 'keys'));
  track.addEventListener('click', e => { if (e.target.dataset?.in) enter(e.target, e.pointerType === 'touch' ? 'touch' : 'mouse'); });
}

// for the browser tests, like window.room.
window.inside = { get open() { return now?.open ?? 0; }, get walked() { return now?.walked ?? 0; }, get look() { return now?.look ?? [0, 0]; }, get wide() { return now?.wide ?? 0; }, get asleep() { return !frame; } };
