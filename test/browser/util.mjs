import { test as base, expect } from '@playwright/test';

// every test fails if the page logs an error, throws, or loads something from another site.
// the visit counter is a pretend one, so tests never add to the real number.
export const test = base.extend({
  counter: async ({}, use) => {
    const open = new Set();
    await use({ open, total: 1024, opened: 0, say(text) { for (const ws of open) ws.send(String(text)); } });
  },
  page: async ({ page, counter }, use) => {
    await page.routeWebSocket(/\/\/visits\./, ws => {
      counter.open.add(ws); counter.opened++;
      ws.onClose(() => counter.open.delete(ws));
      if (counter.total !== null) ws.send(String(counter.total));
    });
    const problems = [];
    page.on('pageerror', e => problems.push(`threw: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error' && !/status of 404/.test(m.text())) problems.push(`console: ${m.text()}`); });
    page.on('request', r => { if (!/^(http:\/\/localhost|data:|blob:)/.test(r.url())) problems.push(`loaded ${r.url()}`); });
    await use(page);
    expect(problems).toEqual([]);
  },
});
export { expect };

export const settled = page => page.waitForFunction(() => window.room?.asleep && room.solved.some(v => v > 0.5));

// where a spot in the room is on the screen right now.
export const spot = (page, x, y) => page.evaluate(([x, y]) => {
  const box = document.getElementById('room').getBoundingClientRect(), p = room.screen(x, y);
  return [box.left + p[0], box.top + p[1]];
}, [x, y]);

// how much of the truth and the reconstruction overlap, from 0 to 1.
export const overlap = page => page.evaluate(() => {
  const a = room.actual, b = room.solved;
  let both = 0, either = 0;
  a.forEach((v, k) => { const p = v > 0.5, q = b[k] > 0.5; both += p && q; either += p || q; });
  return both / either;
});
export const solid = (page, x, y) => page.evaluate(([x, y]) => room.actual[Math.floor(y) * 128 + Math.floor(x)], [x, y]);
