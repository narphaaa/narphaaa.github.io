// npm run og: redraws the link preview image and the icon from the real room.
import { writeFile, readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

const at = p => new URL(`../src/static/${p}`, import.meta.url);

// the icon is an n in the same dots.
const n = ['1011100', '1100110', '1000010', '1000010', '1000010', '1000010'].map(r => r.slice(0, 6));
await writeFile(at('icon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#fff"/><path fill="#1b36c4" d="${
  n.flatMap((r, y) => [...r].flatMap((c, x) => (c === '1' ? [`M${1.4 + x * 5} ${1.4 + y * 5}h4.2v4.2h-4.2z`] : []))).join('')}"/></svg>\n`);

const server = spawn('node', ['scripts/serve.mjs', '--once', '--port', '4175', '--out', 'test-results/og', '--data', 'test/fixtures/github.json'], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise(ready => server.stdout.once('data', ready));
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.goto('http://localhost:4175');
  await page.evaluate(() => {
    const canvas = document.getElementById('room');
    document.querySelectorAll('main, .about, .controls').forEach(e => e.remove());
    document.body.style.cssText = 'max-width:none;margin:0;padding:62px 40px';
    canvas.style.aspectRatio = '1120/506';
  });
  await page.waitForFunction(() => window.room?.asleep && room.solved.some(v => v > 0.5));
  await page.screenshot({ path: at('og.png').pathname });
  console.log(`og.png ${((await readFile(at('og.png'))).length / 1024).toFixed(0)} KB`);
} finally { await browser.close(); server.kill(); }
