// npm run dev: builds, serves on http://localhost:4173, and rebuilds when a file changes.
// the tests use it too, with --data for fixed content and --once to skip watching.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { watch } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { build, REPO } from './build.mjs';
import { fetchAll } from './github.mjs';
import { execFileSync } from 'node:child_process';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const { values } = parseArgs({ options: { data: { type: 'string' }, out: { type: 'string', default: join(ROOT, 'dist') }, port: { type: 'string', default: '4173' }, once: { type: 'boolean' } } });
const TYPES = { '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml' };

// ask GitHub once at the start, not on every save.
const data = values.data ? JSON.parse(await readFile(values.data, 'utf8')) : await fetchAll({
  token: process.env.GITHUB_TOKEN ?? execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim(),
  author: JSON.parse(await readFile(join(ROOT, 'content/fixes.json'), 'utf8')).author, repo: REPO });
await build({ data, out: values.out });

createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  const send = async (file, status) => { const body = await readFile(join(values.out, file)); res.writeHead(status, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(body); };
  try { await send(path.endsWith('/') ? `${path}index.html` : path, 200); }
  catch { await send('404.html', 404).catch(() => res.writeHead(500).end()); }
}).listen(+values.port, '127.0.0.1', () => console.log(`http://localhost:${values.port}`));

if (!values.once) {
  let timer;
  for (const dir of ['src', 'content']) watch(join(ROOT, dir), { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(() => build({ data, out: values.out }).then(() => console.log('rebuilt'), e => console.error(e.message)), 80);
  });
}
