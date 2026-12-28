// the visit count in the footer. it stays connected, so it goes up while you're looking at it.
// nothing shows until there's a number, so if the counter's down the page looks normal.
const at = document.getElementById('visits');
let ws = null, tries = 0, timer = 0;

function show({ data }) {
  if (!/^\d{1,12}$/.test(data)) return;
  const n = +data, text = `${n.toLocaleString('en-GB')} ${n === 1 ? 'visit' : 'visits'}`;
  tries = 0;
  if (text === at.textContent) return;
  if (!at.hidden) { at.classList.remove('up'); void at.offsetWidth; at.classList.add('up'); }   // reading the width restarts the flash
  at.textContent = text; at.hidden = false;
}

function connect() {
  clearTimeout(timer);
  if (ws) return;
  const mine = ws = new WebSocket(at.dataset.from);
  mine.onmessage = show;
  mine.onclose = () => {
    if (ws !== mine) return;
    ws = null;
    timer = setTimeout(connect, Math.min(60_000, 1000 * 2 ** tries++) * (0.5 + Math.random() / 2));
  };
}

function leave() { clearTimeout(timer); const old = ws; ws = null; old?.close(); }

if (at) {
  connect();
  // an open connection stops the browser keeping the page ready for the back button.
  addEventListener('pagehide', leave);
  addEventListener('pageshow', e => { if (e.persisted) connect(); });
}
