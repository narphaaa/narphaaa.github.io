import { test, expect, settled, spot, solid } from './util.mjs';

test('a finger can draw straight up and down without scrolling the page', async ({ page }) => {
  await page.goto('/');
  await settled(page);
  await page.getByRole('button', { name: 'clear the room' }).tap();
  const a = await spot(page, 64, 4), b = await spot(page, 64, 32), cdp = await page.context().newCDPSession(page);
  const touch = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] });
  await touch('touchStart', a);
  for (let i = 1; i <= 10; i++) await touch('touchMove', [a[0] + (b[0] - a[0]) * i / 10, a[1] + (b[1] - a[1]) * i / 10]);
  await touch('touchEnd');
  expect(await page.evaluate(() => scrollY)).toBe(0);
  for (const y of [6, 18, 30]) expect(await solid(page, 64, y), `row ${y}`).toBeGreaterThan(0.5);
  expect(await page.evaluate(() => room.person)).toBeNull();
});

test('on a phone you tap to go in, drag to look and pinch to go further', async ({ page }) => {
  await page.goto('/');
  const button = page.locator('.climbed figure').first().getByRole('button', { name: 'go in' });
  await button.scrollIntoViewIfNeeded();
  await button.tap();
  await expect(page.getByText('drag to look around')).toBeAttached();
  await page.waitForFunction(() => inside.asleep && inside.open === 1);
  const cdp = await page.context().newCDPSession(page), touch = (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  await touch('touchStart', [300, 400]);
  for (let x = 280; x >= 160; x -= 20) await touch('touchMove', [x, 400]);
  await touch('touchEnd');
  await page.waitForFunction(() => inside.look[0] > 0.5);
  await touch('touchStart', [180, 400], [230, 400]);
  for (let d = 10; d <= 120; d += 10) await touch('touchMove', [180 - d, 400], [230 + d, 400]);
  await touch('touchEnd');
  await page.waitForFunction(() => inside.walked > 0.9);
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.touchscreen.tap(200, 500);
  await expect(page.getByRole('dialog')).toBeHidden();
});
