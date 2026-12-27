import { test, expect, settled, spot, solid } from './util.mjs';

test('a finger can draw straight up and down without scrolling the page', async ({ page }) => {
  await page.goto('/');
  await settled(page);
  await page.getByRole('button', { name: 'Clear the room' }).tap();
  const a = await spot(page, 64, 4), b = await spot(page, 64, 32), cdp = await page.context().newCDPSession(page);
  const touch = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] });
  await touch('touchStart', a);
  for (let i = 1; i <= 10; i++) await touch('touchMove', [a[0] + (b[0] - a[0]) * i / 10, a[1] + (b[1] - a[1]) * i / 10]);
  await touch('touchEnd');
  expect(await page.evaluate(() => scrollY)).toBe(0);
  for (const y of [6, 18, 30]) expect(await solid(page, 64, y), `row ${y}`).toBeGreaterThan(0.5);
  expect(await page.evaluate(() => room.person)).toBeNull();
});
