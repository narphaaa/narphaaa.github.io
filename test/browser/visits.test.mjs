import { test, expect } from './util.mjs';

const visits = page => page.locator('footer .visits');

for (const path of ['/', '/seeing-with-radio/']) test(`${path} shows the visits, and the number goes up by itself`, async ({ page, counter }) => {
  await page.goto(path);
  await expect(visits(page)).toHaveText('1,024 visits');
  counter.say(1025);
  await expect(visits(page)).toHaveText('1,025 visits');
  await expect(visits(page)).toHaveClass(/up/);
  expect(counter.opened).toBe(1);
});

test('the first one is a visit, not visits', async ({ page, counter }) => {
  counter.total = 1;
  await page.goto('/');
  await expect(visits(page)).toHaveText('1 visit');
});

test('nothing shows until there is a real number', async ({ page, counter }) => {
  counter.total = null;
  await page.goto('/');
  await expect.poll(() => counter.open.size).toBe(1);
  for (const bad of ['', 'hello', '-4', '<b>1</b>', '1e9']) counter.say(bad);
  await page.waitForTimeout(200);
  await expect(visits(page)).toBeHidden();
  counter.say(7);
  await expect(visits(page)).toHaveText('7 visits');
});

test('it reconnects if the counter drops, and keeps the old number meanwhile', async ({ page, counter }) => {
  await page.goto('/');
  await expect(visits(page)).toHaveText('1,024 visits');
  counter.total = 1030;
  for (const ws of counter.open) await ws.close({ code: 1012 });
  await expect(visits(page)).toHaveText('1,024 visits', { timeout: 300 });
  await expect(visits(page)).toHaveText('1,030 visits');
  expect(counter.opened).toBe(2);
});

test('it lets go when you leave and comes back with the back button', async ({ page, counter }) => {
  await page.goto('/');
  await expect(visits(page)).toHaveText('1,024 visits');
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
  await page.waitForTimeout(1300);
  expect(counter.opened, 'does not reconnect while away').toBe(1);
  counter.total = 1026;
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await expect(visits(page)).toHaveText('1,026 visits');
});

test('the page is allowed to reach the counter and nothing else', async ({ page }) => {
  await page.goto('/');
  const from = await visits(page).getAttribute('data-from');
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp.match(/connect-src ([^;]*)/)[1]).toBe(from);
  expect(from).toMatch(/^wss:\/\/visits\.[a-z0-9-]+\.workers\.dev$/i);
});
