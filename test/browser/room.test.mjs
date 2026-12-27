import { test, expect, settled, spot, overlap, solid } from './util.mjs';

async function drag(page, from, to) {
  await page.mouse.move(...await spot(page, ...from));
  await page.mouse.down();
  await page.mouse.move(...await spot(page, ...to), { steps: 8 });
  await page.mouse.up();
}

test.beforeEach(async ({ page }) => { await page.goto('/'); await settled(page); });

test('the radios work out the name, then the page goes quiet', async ({ page }) => {
  expect(await overlap(page)).toBeGreaterThan(0.85);
  expect(await page.evaluate(() => room.links)).toBe(1744);
  const before = await page.evaluate(() => [...room.solved]);
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => [...room.solved])).toEqual(before);
});

test('taking radios away breaks it, putting them back fixes it', async ({ page }) => {
  const slider = page.getByRole('slider');
  await slider.fill('16');
  await expect(page.locator('#count')).toHaveText('16 radios');
  await settled(page);
  expect(await overlap(page)).toBeLessThan(0.7);
  await slider.fill('72');
  await settled(page);
  expect(await overlap(page)).toBeGreaterThan(0.85);
});

test('letters move out of the way and come back', async ({ page }) => {
  const [x, y] = await page.evaluate(() => { const a = room.actual; const k = a.findIndex((v, k) => v > 0.9 && k % 128 > 30 && k > 128 * 18); return [k % 128 + 0.5, Math.floor(k / 128) + 0.5]; });
  await page.mouse.move(...await spot(page, x, y));
  await page.waitForFunction(() => room.person);
  expect(await solid(page, x + 3.5, y)).toBe(0);
  await page.mouse.move(5, 850);
  await page.waitForFunction(() => !room.person);
  await settled(page);
  expect(await solid(page, x, y)).toBeGreaterThan(0.9);
});

test('drawing, clearing and getting the name back', async ({ page }) => {
  const clear = page.getByRole('button', { name: 'Clear the room' }), copy = page.locator('#copy');
  await expect(copy).toBeHidden();
  await clear.click();
  await expect(page.locator('#what')).toHaveText(/empty/);
  expect(await page.evaluate(() => Math.max(...room.actual))).toBe(0);
  await drag(page, [30, 10], [90, 26]);
  expect(await solid(page, 60, 18)).toBeGreaterThan(0.9);
  await expect(copy).toBeVisible();
  await page.mouse.move(5, 850);
  await settled(page);
  expect(await overlap(page)).toBeGreaterThan(0.9);
  await clear.click();
  await expect(copy).toBeHidden();
  await page.getByRole('button', { name: 'Put my name back' }).click();
  await expect(page.locator('#what')).toHaveText(/my name/);
  await settled(page);
  expect(await overlap(page)).toBeGreaterThan(0.85);
});

test('a copied link opens the same drawing for someone else', async ({ page, context, browser }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Clear the room' }).click();
  await drag(page, [30, 10], [90, 26]);
  await page.getByRole('button', { name: 'Copy a link to it' }).click();
  await expect(page.locator('#copy')).toHaveText('Copied');
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toContain('/#d=');
  const other = await (await browser.newContext()).newPage();
  await other.goto(link);
  await settled(other);
  await expect(other.locator('#what')).toHaveText(/Someone drew this/);
  expect(await solid(other, 60, 18)).toBe(1);
  expect(await overlap(other)).toBeGreaterThan(0.9);
  await other.context().close();
});

test('a broken link just shows the name', async ({ page }) => {
  await page.goto('about:blank');
  await page.goto('/#d=<script>alert(1)</script>');
  await settled(page);
  await expect(page.locator('#what')).toHaveText(/my name/);
  expect(await overlap(page)).toBeGreaterThan(0.85);
});

test('the guestbook link carries the drawing to GitHub', async ({ page }) => {
  await drag(page, [30, 4], [90, 4]);
  const href = await page.getByRole('link', { name: 'Leave it in the guestbook' }).getAttribute('href');
  expect(href).toMatch(/^https:\/\/github\.com\/narphaaa\/narphaaa\.github\.io\/issues\/new\?/);
  expect(new URL(href).searchParams.get('body')).toMatch(/^drawing: [rb][\w-]+$/m);
});

test('a guestbook drawing goes back in the room', async ({ page }) => {
  await page.getByRole('button', { name: 'Drawing by house-visitor' }).click();
  await expect(page.locator('#what')).toHaveText(/^house-visitor drew this/);
  await expect(page.locator('#room')).toBeInViewport();
  await settled(page);
  expect(await solid(page, 40, 25)).toBe(1);
});

test('it all works from the keyboard', async ({ page }) => {
  await page.getByRole('button', { name: 'Clear the room' }).click();
  await page.locator('#room').focus();
  await page.keyboard.press('ArrowLeft');
  expect(await page.evaluate(() => room.person)).toEqual([62, 18]);
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  expect(await solid(page, 62, 18)).toBe(1);
  await expect(page.locator('#copy')).toBeVisible();
});

test('scrolling turns the room', async ({ page }) => {
  const before = await page.evaluate(() => room.camera);
  await page.mouse.wheel(0, 300);
  await page.waitForFunction(yaw => room.camera.yaw > yaw + 0.1, before.yaw);
  expect(await page.evaluate(() => room.camera.pitch)).toBeLessThan(before.pitch);
});

test('with reduced motion nothing moves on its own', async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
  await page.goto('/');
  await settled(page);
  const camera = await page.evaluate(() => room.camera);
  expect(camera.pitch).toBeCloseTo(0.92, 5);
  await page.mouse.wheel(0, 300);
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => room.camera)).toEqual(camera);
  await page.context().close();
});
