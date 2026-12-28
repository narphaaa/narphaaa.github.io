// turns content and GitHub data into HTML. pure functions, no network or files.
import { decode, rows } from '../src/js/codec.js';
import { GX, GY } from '../src/js/solver.js';

export const escape = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function safeUrl(url) {
  if (!/^https:\/\/[^\s"'<>]+$/.test(url)) throw new Error(`not an https link: ${url}`);
  return escape(url);
}

const section = (label, body) => `<section><h3>${escape(label)}</h3>${body}</section>`;
const list = (items, attrs = '') => `<ul${attrs}>${items.map(i => `<li>${i}</li>`).join('')}</ul>`;
const groupBy = (items, key) => items.reduce((m, i) => m.set(key(i), [...(m.get(key(i)) ?? []), i]), new Map());

export function renderMade(made) {
  const groups = groupBy(made, m => m.kind);
  return '<h2>made</h2>\n' + [...groups].map(([kind, items]) =>
    section(kind, list(items.map(m => `<a href="${safeUrl(m.url)}"${m.shape ? ` data-shape="${escape(m.shape)}"` : ''}>${escape(m.name)}</a>, ${escape(m.about)}${m.why ? `<span class="why">${escape(m.why)}</span>` : ''}`), ' class="text"'))).join('\n');
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export function day(d) {
  const real = /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`);
  if (!real || isNaN(real) || real.toISOString().slice(0, 10) !== d) throw new Error(`dates look like 2027-01-31, not ${d}`);
  return `${+d.slice(8)} ${MONTHS[d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
}
const newestFirst = items => [...items].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

export function renderWriting(writing) {
  if (!writing.length) return '';
  return '<h2>wrote</h2>\n' + newestFirst(writing).map(({ slug, date, title, about }) => {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) throw new Error(`slugs look like seeing-with-radio, not ${slug}`);
    if (!title || !about) throw new Error(`${slug} needs a title and an about`);
    return section(day(date), list([`<a href="/${slug}/">${escape(title)}</a>, ${escape(about)}`], ' class="text"'));
  }).join('\n');
}

// in is where the camera walks to when you go in, across and down the photo from 0 to 1.
// a third number stops it going too far.
function photo({ photo: file, alt, size, in: to, big }) {
  if (!/^[\w-]+\.(jpe?g|png|webp|avif)$/i.test(file)) throw new Error(`photos are file names in src/static/photos, not ${file}`);
  if (!alt) throw new Error(`${file} needs "alt": a few words saying what it shows`);
  if (to && !((to.length === 2 || to.length === 3) && to.every(v => v > 0 && v < 1))) throw new Error(`${file} needs "in" to be numbers between 0 and 1, like [0.5, 0.4]`);
  const inside = to ? ` data-in="${to.join(' ')}"${big ? ` data-big="/photos/big/${file}"` : ''}` : '';
  return `<img src="/photos/${file}" alt="${escape(alt)}"${size ? ` width="${+size[0]}" height="${+size[1]}"` : ''}${inside} loading="lazy">`;
}

const arrow = (by, label, path) => `<button type="button" data-by="${by}" aria-label="${label}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg></button>`;
export function renderClimbed(climbed) {
  if (!climbed.length) return '';
  return '<h2>climbed</h2>\n' + list(climbed.map(({ name, date, about, photos }) => {
    if (!photos?.length) throw new Error(`${name} needs at least one photo`);
    const many = photos.length > 1, deep = photos.some(p => p.in);
    const goIn = deep ? '<button type="button" class="in" hidden>go in</button>' : '';
    const arrows = many ? `<div class="arrows" hidden>${arrow(-1, 'previous photo', 'M15 5l-7 7 7 7')}<span class="count" aria-live="polite"></span>${arrow(1, 'next photo', 'M9 5l7 7-7 7')}</div>` : '';
    return `<figure><div class="${many ? 'slides' : 'single'}"><div class="track"${many ? ` tabindex="0" role="group" aria-label="${escape(name)} photos"` : ''}>${photos.map(photo).join('')}</div>${goIn || arrows ? `<div class="bar" hidden>${goIn}${arrows}</div>` : ''}</div>`
      + `<figcaption>${escape(name)} <time datetime="${escape(date)}">${day(date)}</time><span class="why">${escape(about)}</span></figcaption></figure>`;
  }), ' class="climbed"');
}

export function renderLog(log) {
  if (!log.length) return '';
  const entry = e => {
    if (!e.text) throw new Error(`the log entry for ${e.date} has no text`);
    const text = e.url ? `<a href="${safeUrl(e.url)}">${escape(e.text)}</a>` : escape(e.text);
    if (!e.photo) return text;
    return text + photo(e);
  };
  const groups = groupBy(newestFirst(log), e => e.date);
  return '<h2>log</h2>\n' + [...groups].map(([date, items]) => section(day(date), list(items.map(entry)))).join('\n');
}

// "fix(core): stop cutting `x`" turns into "stop cutting x", and "Fix the y" into "fix the y"
export function tidyTitle(title) {
  return title.trim().replaceAll('`', '')
    .replace(/^(fix|feat|docs|chore|refactor|perf|test|build|ci|style|plugin)(\([^)]*\))?!?:\s+(?=\S)/, '')
    .replace(/(?<=^|: )[A-Z][a-z']*(?!\w)/g, word => word.toLowerCase());   // leaves NetIO, CUU and so on alone
}

export function groupFixes(pulls, { first = {}, skip = {} } = {}) {
  const kept = pulls.filter(p => !(p.repo in skip) && !(`${p.repo}#${p.number}` in skip));
  return [...groupBy(kept, p => p.repo)].map(([repo, items]) => {
    const order = first[repo] ?? [], rank = p => { const i = order.indexOf(p.number); return i < 0 ? Infinity : i; };
    items.sort((a, b) => (rank(a) === rank(b) ? b.mergedAt.localeCompare(a.mergedAt) || b.number - a.number : rank(a) - rank(b)));
    return { repo, items };
  }).sort((a, b) => b.items.length - a.items.length || a.repo.toLowerCase().localeCompare(b.repo.toLowerCase()));
}

// a, b and c. after four it's a, b, c and 2 more.
const names = all => { const some = all.length > 4 ? [...all.slice(0, 3), `${all.length - 3} more`] : all; return `${some.slice(0, -1).join(', ')} and ${some.at(-1)}`; };

// just the project and how many, the actual list is folded. most people only want the overview.
// projects with a single fix share one line at the end.
export function renderFixed(pulls, config = {}) {
  const groups = groupFixes(pulls, config), total = groups.reduce((n, g) => n + g.items.length, 0);
  if (!total) return '';
  const name = g => g.repo.split('/')[1], single = groups.filter(g => g.items.length === 1), shared = single.length > 1 ? single : [];
  const link = p => `<a href="${safeUrl(p.url)}">${escape(tidyTitle(p.title))}</a>`;
  return `<h2>fixed</h2>\n<p class="lead">i also fix bugs in other people's projects, ${total} so far.${config.why ? ` ${escape(config.why)}` : ''}</p>\n` + [...groups.filter(g => !shared.includes(g)).map(g => {
    const { repo, items } = g, about = config.about?.[repo], many = `${items.length} fix${items.length > 1 ? 'es' : ''}`;
    return section(name(g), `<details><summary>${about ? `${escape(about)}, ` : ''}<span>${many}</span></summary>${list(items.map(link))}</details>`);
  }), ...(shared.length ? [section('others', `<details><summary>${escape(names(shared.map(name)))}, <span>1 fix each</span></summary>${list(shared.map(g => `${escape(name(g))}: ${link(g.items[0])}`))}</details>`)] : [])].join('\n');
}

export function renderGuests(guests) {
  if (!guests.length) return '';
  return `<h2>guestbook</h2>\n<p>stuff people left in here. pick one to put it back.</p>\n<ul class="guests">` + guests.map(({ code, by }) => {
    const path = rows(decode(code)).map(([x, y, n]) => `M${x} ${y}h${n}v1h-${n}z`).join('');
    return `<li><button type="button" data-drawing="${escape(code)}" data-by="${escape(by)}"><svg viewBox="0 0 ${GX} ${GY}" aria-hidden="true"><path d="${path}"/></svg><span class="unseen">drawing by </span>${escape(by)}</button></li>`;
  }).join('') + '</ul>';
}

export const fill = (template, values) => template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
  if (!(key in values)) throw new Error(`nothing to put in {{${key}}}`);
  return values[key];
});
