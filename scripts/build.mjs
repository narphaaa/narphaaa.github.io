// npm run build [-- --data file.json] [--out dir]
// builds the whole site into dist/. without --data it asks GitHub for the latest fixes and guestbook.
import { readFile, writeFile, mkdir, rm, cp } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import * as esbuild from 'esbuild';
import { fetchAll } from './github.mjs';
import { fill, escape, day, renderWriting, renderClimbed, renderMade, renderLog, renderFixed, renderGuests } from './render.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const REPO = 'narphaaa/narphaaa.github.io';
const URL_ = process.env.SITE_URL ?? 'https://narphaaa.github.io';
const VISITS = process.env.VISITS_URL ?? 'wss://visits.narphaaa.workers.dev';   // see counter/
const read = (...p) => readFile(join(ROOT, ...p), 'utf8'), json = async (...p) => JSON.parse(await read(...p));

function token() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  try { return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); }
  catch { throw new Error('set GITHUB_TOKEN or run "gh auth login". to build offline: npm run build -- --data test/fixtures/github.json'); }
}

export async function build({ data, out = join(ROOT, 'dist') } = {}) {
  const fixes = await json('content/fixes.json');
  const { pulls, guests } = data ?? await fetchAll({ token: token(), author: fixes.author, repo: REPO });
  if (!pulls.length) throw new Error('github returned no pull requests, that cant be right. not building an empty page');

  const [bundle, styles] = await Promise.all([
    esbuild.build({ entryPoints: [join(ROOT, 'src/js/main.js')], bundle: true, minify: true, format: 'esm', target: 'es2022', write: false }),
    esbuild.build({ entryPoints: [join(ROOT, 'src/style.css')], minify: true, write: false }),
  ]);
  const js = bundle.outputFiles[0].text.trim().replaceAll('</script', '<\\/script'), css = styles.outputFiles[0].text.trim();
  const noscript = '#room,.about,.controls{display:none}h1.unseen{position:static;width:auto;height:auto;clip-path:none;font-size:1.5rem}';
  const hash = text => `'sha256-${createHash('sha256').update(text).digest('base64')}'`;
  const csp = `default-src 'none'; script-src ${hash(js)}; style-src ${hash(css)} ${hash(noscript)}; font-src 'self'; img-src 'self'; connect-src ${VISITS}; base-uri 'none'; form-action 'none'`;

  const [head, share, socials, writing] = [await read('src/head.html'), await read('src/share.html'), (await read('src/socials.html')).trim(), await json('content/writing.json')];
  const page = async (file, values) => fill(await read('src', file), { ...values, js, socials, visits: `<p class="visits" id="visits" data-from="${VISITS}" hidden></p>`, head: fill(head, { csp, css, noscript, title: values.title }).trim() });
  const description = 'i build stuff, lowkey because something annoyed me or i just got curious how shi works. mostly software so far, getting into electronics rn.';
  const shared = values => fill(share, { site: URL_, ...values }).trim();
  const [index, missing, ...posts] = await Promise.all([
    page('index.html', {
      title: 'nathan', share: shared({ title: 'nathan', description, url: `${URL_}/`, type: 'website' }), wrote: renderWriting(writing), repo: `https://github.com/${REPO}`,
      made: renderMade(await json('content/made.json')), log: renderLog(await json('content/log.json')),
      climbed: renderClimbed(await json('content/climbed.json')), fixed: renderFixed(pulls, fixes), guests: renderGuests(guests),
    }),
    page('404.html', { title: 'not found' }),
    ...writing.map(async w => {
      const title = escape(w.title);
      return page('writing.html', {
        title, date: w.date, day: day(w.date), body: (await read('content/writing', `${w.slug}.html`)).trim(),
        share: shared({ title, description: escape(w.about), url: `${URL_}/${w.slug}/`, type: 'article' }),
      });
    }),
  ]);

  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  await cp(join(ROOT, 'src/static'), out, { recursive: true });
  const urls = ['/', ...writing.map(w => `/${w.slug}/`)].map(path => `<url><loc>${URL_}${path}</loc></url>`).join('');
  await Promise.all(writing.map(w => mkdir(join(out, w.slug))));
  await Promise.all([
    ...writing.map((w, i) => writeFile(join(out, w.slug, 'index.html'), posts[i])),
    writeFile(join(out, 'index.html'), index),
    writeFile(join(out, '404.html'), missing),
    writeFile(join(out, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${URL_}/sitemap.xml\n`),
    writeFile(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>\n`),
  ]);
  return { pulls: pulls.length, guests: guests.length, bytes: Buffer.byteLength(index) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { data: { type: 'string' }, out: { type: 'string' } } });
  const data = values.data && JSON.parse(await readFile(values.data, 'utf8'));
  try {
    const r = await build({ data, out: values.out });
    console.log(`built ${(r.bytes / 1024).toFixed(0)} KB from ${r.pulls} merged pull requests and ${r.guests} drawings`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
