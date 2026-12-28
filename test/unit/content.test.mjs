import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access, readdir } from 'node:fs/promises';
import { renderMade, renderWriting, renderClimbed, renderLog, renderFixed, renderGuests, groupFixes, tidyTitle, fill } from '../../scripts/render.mjs';
import { readGuests, readPulls, fetchAll } from '../../scripts/github.mjs';
import { encode } from '../../src/js/codec.js';
import { shapes } from '../../src/js/shapes.js';
import { house, wave } from '../helpers.mjs';

const root = new URL('../../', import.meta.url), json = async p => JSON.parse(await readFile(new URL(p, root)));
const pull = (repo, number, title = `Fix ${number}`, mergedAt = `2026-12-${10 + number}T00:00:00Z`) => ({ repo, number, title, mergedAt, url: `https://github.com/${repo}/pull/${number}` });

test('the real content files are valid', async () => {
  const log = await json('content/log.json'), fixes = await json('content/fixes.json');
  const made = await json('content/made.json');
  renderMade(made);
  for (const { name, shape } of made) assert.ok(!shape || shape in shapes, `${name} wants a shape called ${shape}, which isn't in shapes.js`);
  renderLog(log);
  const climbed = await json('content/climbed.json');
  renderClimbed(climbed);
  for (const p of climbed.flatMap(c => c.photos)) for (const folder of ['', ...(p.in ? ['depth/', 'behind/'] : []), ...(p.big ? ['big/'] : [])])
    await access(new URL(`src/static/photos/${folder}${p.photo}`, root)).catch(() => assert.fail(`photos/${folder}${p.photo} is missing${folder === 'big/' ? '' : ', scripts/depth.py makes it'}`));
  const writing = await json('content/writing.json');
  renderWriting(writing);
  for (const { slug } of writing) await access(new URL(`content/writing/${slug}.html`, root));
  for (const { photo } of log) if (photo) await access(new URL(`src/static/photos/${photo}`, root));
  assert.ok(fixes.author);
});

test('titles are tidied without breaking command names', () => {
  assert.equal(tidyTitle('fix(youtube): stop cutting `x`'), 'stop cutting x');
  assert.equal(tidyTitle('zsh completion: Fix file names'), 'zsh completion: fix file names');
  assert.equal(tidyTitle('icat kitten: Fix --place'), 'icat kitten: fix --place');
  assert.equal(tidyTitle('notifications: show text'), 'notifications: show text');
  assert.equal(tidyTitle('fix: '), 'fix:');
  assert.equal(tidyTitle("Don't cut URLs"), "don't cut URLs");
  assert.equal(tidyTitle('NetIO: fixes the order'), 'NetIO: fixes the order');
  assert.equal(tidyTitle('Zero-pad the year'), 'zero-pad the year');
  assert.equal(tidyTitle('CUU stops early'), 'CUU stops early');
});

test('fixes are grouped, ordered and filtered', () => {
  const pulls = [pull('a/one', 1), pull('b/big', 1), pull('b/big', 2), pull('b/big', 3), pull('c/hidden', 1), pull('a/one', 2)];
  const groups = groupFixes(pulls, { first: { 'b/big': [2] }, skip: { 'c/hidden': 'why', 'a/one#2': 'why' } });
  assert.deepEqual(groups.map(g => [g.repo, ...g.items.map(i => i.number)]), [['b/big', 2, 3, 1], ['a/one', 1]]);
});

test('each project is one line with its fixes folded inside', () => {
  const html = renderFixed([pull('b/big', 1), pull('b/big', 2), pull('a/new', 1)], { about: { 'b/big': 'a <thing>' } });
  assert.match(html, /projects, 3 so far\./);
  assert.match(html, /<h3>big<\/h3><details><summary>a &lt;thing&gt;, <span>2 fixes<\/span>/);
  assert.match(html, /<h3>new<\/h3><details><summary><span>1 fix<\/span>/, 'works without a description');
  assert.equal(html.match(/<a /g).length, 3);
  assert.match(renderFixed([pull('a/new', 1)], { why: 'bc <i> felt like it' }), /1 so far\. bc &lt;i&gt; felt like it<\/p>/);
  assert.equal(renderFixed([]), '');
});

test('projects with one fix share a line', () => {
  const singles = n => Array.from({ length: n }, (_, i) => pull(`x/p${i + 1}`, 1, `Mend ${i + 1}`)), said = n => renderFixed([pull('b/big', 1), pull('b/big', 2), ...singles(n)]);
  assert.match(said(1), /<h3>p1<\/h3>.*<span>1 fix<\/span>/, 'just one stays on its own');
  assert.doesNotMatch(said(1), /others/);
  const html = said(3), last = html.slice(html.indexOf('<h3>others</h3>'));
  assert.equal(html.match(/<h3>/g).length, 2);
  assert.ok(html.indexOf('<h3>big') < html.indexOf('<h3>others'));
  assert.match(last, /<summary>p\d, p\d and p\d, <span>1 fix each<\/span>/);
  for (const i of [1, 2, 3]) assert.match(last, new RegExp(`p${i}: <a href="https://github.com/x/p${i}/pull/1">mend ${i}</a>`));
  assert.match(html, /5 so far/);
  assert.match(said(6), /<summary>p\d, p\d, p\d and 3 more, </);
});

test('no photo gives away where or when it was taken', async () => {
  const dir = new URL('src/static/photos/', root);
  for (const file of await readdir(dir, { recursive: true })) if (/\.\w+$/.test(file)) assert.ok(!/Exif|EXIF|http:\/\/ns\.adobe\.com\/xap/.test(await readFile(new URL(file, dir), 'latin1')), `${file} still has its hidden data, strip it first`);
});

test('mountains need photos with descriptions, and only get arrows with more than one', () => {
  assert.equal(renderClimbed([]), '');
  const one = { photo: 'a.webp', size: [3, 4], alt: 'a hill' }, ok = { name: 'a <hill>', date: '2026-10-01', about: 'up', photos: [one] };
  assert.match(renderClimbed([ok]), /<img src="\/photos\/a.webp" alt="a hill" width="3" height="4" loading="lazy">.*<figcaption>a &lt;hill&gt; <time datetime="2026-10-01">1 oct 2026</);
  assert.doesNotMatch(renderClimbed([ok]), /<button/);
  assert.equal(renderClimbed([{ ...ok, photos: [one, one] }]).match(/<button/g).length, 2);
  const deep = renderClimbed([{ ...ok, photos: [{ ...one, in: [0.5, 0.4], big: true }] }]);
  assert.match(deep, /data-in="0.5 0.4" data-big="\/photos\/big\/a.webp".*<button type="button" class="in" hidden>go in/);
  for (const to of [[0.5], [0, 0.5], [0.5, 1.2], ['"', 0.5]]) assert.throws(() => renderClimbed([{ ...ok, photos: [{ ...one, in: to }] }]), JSON.stringify(to));
  for (const bad of [{ photo: '../a.webp' }, { photo: undefined }, { alt: '' }]) assert.throws(() => renderClimbed([{ ...ok, photos: [{ ...one, ...bad }] }]), JSON.stringify(bad));
  for (const bad of [{ photos: [] }, { photos: undefined }, { date: '1st oct' }]) assert.throws(() => renderClimbed([{ ...ok, ...bad }]), JSON.stringify(bad));
});

test('writing is newest first, links to its page, and is strict about mistakes', () => {
  assert.equal(renderWriting([]), '');
  const html = renderWriting([{ slug: 'old', date: '2026-01-02', title: 'old one', about: 'a' }, { slug: 'new-one', date: '2027-01-02', title: 'a <new> one', about: 'b' }]);
  assert.match(html, /<h3>2 jan 2027<\/h3><ul class="text"><li><a href="\/new-one\/">a &lt;new&gt; one<\/a>, b/);
  assert.ok(html.indexOf('new-one') < html.indexOf('/old/'));
  for (const bad of [{ slug: '../x' }, { slug: 'Has Spaces' }, { date: '27 dec' }, { title: '' }, { about: undefined }]) assert.throws(() => renderWriting([{ slug: 'ok', date: '2027-01-02', title: 't', about: 'a', ...bad }]), JSON.stringify(bad));
});

test('text from other people cannot become HTML', () => {
  const html = renderFixed([{ ...pull('a/<b>', 1, '<img src=x onerror=alert(1)> "&'), url: 'https://github.com/a/b/pull/1' }]);
  assert.doesNotMatch(html, /<img|<b>/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt; &quot;&amp;/);
  assert.throws(() => renderFixed([{ ...pull('a/b', 1), url: 'javascript:alert(1)' }]));
  assert.doesNotMatch(renderGuests([{ code: encode(house()), by: '"><script>' }]), /<script>/);
});

test('the log is hidden while empty, newest first, and strict about mistakes', () => {
  assert.equal(renderLog([]), '');
  const html = renderLog([{ date: '2027-01-02', text: 'Older' }, { date: '2027-01-31', text: 'Newer', photo: 'led.jpg', alt: 'An LED' }]);
  assert.ok(html.indexOf('Newer') < html.indexOf('Older'));
  assert.match(html, /31 jan 2027/);
  assert.match(html, /<img src="\/photos\/led.jpg" alt="An LED"/);
  for (const bad of [{ date: '2027-02-30', text: 'x' }, { date: '1/2/27', text: 'x' }, { date: '2027-01-01' }, { date: '2027-01-01', text: 'x', photo: '../x.png', alt: 'x' }, { date: '2027-01-01', text: 'x', photo: 'x.png' }]) assert.throws(() => renderLog([bad]), JSON.stringify(bad));
});

const issue = (over = {}) => ({ body: `hi\n\ndrawing: ${encode(house())}\n`, lastEditedAt: null, author: { login: 'a' }, timelineItems: { nodes: [{ createdAt: '2027-01-02T00:00:00Z', label: { name: 'guestbook' } }] }, ...over });

test('only approved, untouched, valid drawings get into the guestbook', () => {
  assert.equal(readGuests([issue()]).length, 1);
  assert.equal(readGuests([issue({ body: issue().body.replaceAll('\n', '\r\n') })]).length, 1, 'GitHub sends CRLF');
  assert.equal(readGuests([issue({ timelineItems: { nodes: [] } })]).length, 0, 'never labelled');
  assert.equal(readGuests([issue({ lastEditedAt: '2027-01-01T00:00:00Z' })]).length, 1, 'edited, then approved');
  assert.equal(readGuests([issue({ lastEditedAt: '2027-01-03T00:00:00Z' })]).length, 0, 'edited after approval');
  assert.equal(readGuests([issue({ body: 'drawing: rubbish' }), issue({ body: null }), issue({ body: 'hello' })]).length, 0);
  assert.equal(readGuests([issue({ author: null })])[0].by, 'someone');
  assert.equal(renderGuests([]), '');
  assert.equal((renderGuests([{ code: encode(house()), by: 'a' }, { code: encode(wave()), by: 'b' }]).match(/<button/g)).length, 2);
});

const reply = data => ({ ok: true, status: 200, json: async () => ({ data }) });
test('GitHub results are paged through', async () => {
  const node = n => ({ number: n, title: 't', url: 'https://github.com/a/b/pull/1', mergedAt: '2026-01-01T00:00:00Z', repository: { nameWithOwner: 'a/b', isPrivate: false, owner: { login: 'a' } } });
  const fetch = async (_, { body }) => {
    const { query, variables } = JSON.parse(body);
    if (query.includes('issues(')) return reply({ repository: { issues: { nodes: [issue()], pageInfo: { hasNextPage: false } } } });
    return reply({ user: { pullRequests: variables.after ? { nodes: [node(2), null], pageInfo: { hasNextPage: false } } : { nodes: [node(1)], pageInfo: { hasNextPage: true, endCursor: 'x' } } } });
  };
  const got = await fetchAll({ token: 't', author: 'me', repo: 'me/site', fetch });
  assert.deepEqual(got.pulls.map(p => p.number), [1, 2]);
  assert.equal(got.guests.length, 1);
  const from = (login, isPrivate) => ({ ...node(3), repository: { nameWithOwner: `${login}/r`, isPrivate, owner: { login } } });
  assert.deepEqual(readPulls([null, from('Me', false), from('them', true)], 'me'), [], 'own and private repos stay out');
});

test('a bad token fails with a clear message instead of building an empty page', async () => {
  await assert.rejects(fetchAll({ token: 't', author: 'a', repo: 'a/b', fetch: async () => ({ ok: false, status: 401 }) }), /GitHub: HTTP 401/);
});

test('a template with a missing value is an error', () => {
  assert.equal(fill('{{a}}', { a: '$&' }), '$&');
  assert.throws(() => fill('{{b}}', {}), /\{\{b\}\}/);
});
