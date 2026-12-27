// Turns content and GitHub data into HTML. Pure functions, no network or files.
import { decode, rows } from '../src/js/codec.js';
import { GX, GY } from '../src/js/solver.js';

export const escape = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function safeUrl(url) {
  if (!/^https:\/\/[^\s"'<>]+$/.test(url)) throw new Error(`Not an https link: ${url}`);
  return escape(url);
}

const section = (label, body) => `<section><h3>${escape(label)}</h3>${body}</section>`;
const list = (items, attrs = '') => `<ul${attrs}>${items.map(i => `<li>${i}</li>`).join('')}</ul>`;
const groupBy = (items, key) => items.reduce((m, i) => m.set(key(i), [...(m.get(key(i)) ?? []), i]), new Map());

export function renderMade(made) {
  const groups = groupBy(made, m => m.kind);
  return '<h2>Made</h2>\n' + [...groups].map(([kind, items]) =>
    section(kind, list(items.map(m => `<a href="${safeUrl(m.url)}">${escape(m.name)}</a>, ${escape(m.about)}`), ' class="text"'))).join('\n');
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function renderLog(log) {
  if (!log.length) return '';
  const day = d => {
    const real = /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`);
    if (!real || isNaN(real) || real.toISOString().slice(0, 10) !== d) throw new Error(`Log dates look like 2027-01-31, not ${d}`);
    return `${+d.slice(8)} ${MONTHS[d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
  };
  const entry = e => {
    if (!e.text) throw new Error(`The log entry for ${e.date} has no text`);
    const text = e.url ? `<a href="${safeUrl(e.url)}">${escape(e.text)}</a>` : escape(e.text);
    if (!e.photo) return text;
    if (!/^[\w-]+\.(jpe?g|png|webp|avif)$/i.test(e.photo)) throw new Error(`Photos are file names in src/static/photos, not ${e.photo}`);
    if (!e.alt) throw new Error(`${e.photo} needs "alt": a few words saying what it shows`);
    return `${text}<img src="/photos/${e.photo}" alt="${escape(e.alt)}" loading="lazy">`;
  };
  const groups = groupBy([...log].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)), e => e.date);
  return '<h2>Log</h2>\n' + [...groups].map(([date, items]) => section(day(date), list(items.map(entry)))).join('\n');
}

// "fix(core): stop cutting `x`" reads better on a page as "Stop cutting x"
export function tidyTitle(title) {
  const bare = title.trim().replace(/^[a-z]+(\([^)]*\))?!?:\s+(?=\S)/, m => (/^(fix|feat|docs|chore|refactor|perf|test|build|ci|style|plugin)\b/.test(m) ? '\0' : m));
  const text = bare.startsWith('\0') ? bare[1].toUpperCase() + bare.slice(2) : bare;
  return text.replaceAll('`', '');
}

export function groupFixes(pulls, { first = {}, skip = {} } = {}) {
  const kept = pulls.filter(p => !(p.repo in skip) && !(`${p.repo}#${p.number}` in skip));
  return [...groupBy(kept, p => p.repo)].map(([repo, items]) => {
    const order = first[repo] ?? [], rank = p => { const i = order.indexOf(p.number); return i < 0 ? Infinity : i; };
    items.sort((a, b) => (rank(a) === rank(b) ? b.mergedAt.localeCompare(a.mergedAt) || b.number - a.number : rank(a) - rank(b)));
    return { repo, items };
  }).sort((a, b) => b.items.length - a.items.length || a.repo.toLowerCase().localeCompare(b.repo.toLowerCase()));
}

export function renderFixed(pulls, config = {}) {
  const groups = groupFixes(pulls, config), show = config.show ?? 4;
  if (!groups.length) return '';
  const link = p => `<a href="${safeUrl(p.url)}">${escape(tidyTitle(p.title))}</a>`;
  return '<h2>Fixed</h2>\n' + groups.map(({ repo, items }) => {
    const name = repo.split('/')[1];
    // Hiding a single line behind "1 more" would be silly.
    if (items.length <= show + 1) return section(name, list(items.map(link)));
    const rest = items.slice(show);
    return section(name, `<div>${list(items.slice(0, show).map(link))}<details><summary>${rest.length} more in ${escape(name)}</summary>${list(rest.map(link))}</details></div>`);
  }).join('\n');
}

export function renderGuests(guests) {
  if (!guests.length) return '';
  return `<h2>Guestbook</h2>\n<p>Things people have left in the room. Pick one to put it back.</p>\n<ul class="guests">` + guests.map(({ code, by }) => {
    const path = rows(decode(code)).map(([x, y, n]) => `M${x} ${y}h${n}v1h-${n}z`).join('');
    return `<li><button type="button" data-drawing="${escape(code)}" data-by="${escape(by)}"><svg viewBox="0 0 ${GX} ${GY}" aria-hidden="true"><path d="${path}"/></svg><span class="unseen">Drawing by </span>${escape(by)}</button></li>`;
  }).join('') + '</ul>';
}

export const fill = (template, values) => template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
  if (!(key in values)) throw new Error(`Nothing to put in {{${key}}}`);
  return values[key];
});
