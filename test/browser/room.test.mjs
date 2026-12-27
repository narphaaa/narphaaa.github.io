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
  const clear = page.getByRole('button', { name: 'clear the room' }), copy = page.locator('#copy');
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
  await page.getByRole('button', { name: 'put my name back' }).click();
  await expect(page.locator('#what')).toHaveText(/my name/);
  await settled(page);
  expect(await overlap(page)).toBeGreaterThan(0.85);
});

test('a copied link opens the same drawing for someone else', async ({ page, context, browser }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'clear the room' }).click();
  await drag(page, [30, 10], [90, 26]);
  await page.getByRole('button', { name: 'copy link' }).click();
  await expect(page.locator('#copy')).toHaveText('copied');
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toContain('/#d=');
  const other = await (await browser.newContext()).newPage();
  await other.goto(link);
  await settled(other);
  await expect(other.locator('#what')).toHaveText(/^someone drew this/);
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
  const href = await page.getByRole('link', { name: 'add to guestbook' }).getAttribute('href');
  expect(href).toMatch(/^https:\/\/github\.com\/narphaaa\/narphaaa\.github\.io\/issues\/new\?/);
  expect(new URL(href).searchParams.get('body')).toMatch(/^drawing: [rb][\w-]+$/m);
});

test('a guestbook drawing goes back in the room', async ({ page }) => {
  await page.getByRole('button', { name: 'drawing by house-visitor' }).click();
  await expect(page.locator('#what')).toHaveText(/^house-visitor drew this/);
  await expect(page.locator('#room')).toBeInViewport();
  await settled(page);
  expect(await solid(page, 40, 25)).toBe(1);
});

test('it all works from the keyboard', async ({ page }) => {
  await page.getByRole('button', { name: 'clear the room' }).click();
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
  const before = await page.evaluate(() => room.actual.join());
  await page.locator('[data-shape]').first().hover();
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => room.actual.join())).toBe(before);
  await page.mouse.wheel(0, 300);
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => room.camera)).toEqual(camera);
  await page.context().close();
});

test('typing a name spells it, and emptying the box brings mine back', async ({ page }) => {
  const mine = await page.evaluate(() => [...room.actual]), box = page.getByRole('textbox');
  await box.fill('sam');
  await expect(page.locator('#what')).toHaveText("that's yours.");
  await settled(page);
  expect(await page.evaluate(() => [...room.actual])).not.toEqual(mine);
  expect(await overlap(page)).toBeGreaterThan(0.85);
  await expect(page.locator('#copy')).toBeVisible();
  await box.fill('');
  await expect(page.locator('#what')).toHaveText("that's my name.");
  await expect(page.locator('#copy')).toBeHidden();
  expect(await page.evaluate(() => [...room.actual])).toEqual(mine);
});

test('a link with a name in it opens with that name', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('textbox').fill('zoë & co');
  const typed = await page.evaluate(() => [...room.actual]);
  await page.getByRole('button', { name: 'copy link' }).click();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toMatch(/#say=zo%C3%AB%20%26%20co$/);
  const other = await context.newPage();
  await other.goto(link);
  await settled(other);
  await expect(other.locator('#what')).toHaveText('someone sent you this.');
  await expect(other.getByRole('textbox')).toHaveValue('zoë & co');
  expect(await other.evaluate(() => [...room.actual])).toEqual(typed);
});

test('odd names in links are cut short or ignored', async ({ page }) => {
  for (const [hash, value] of [['#say=' + 'w'.repeat(500), 'w'.repeat(12)], ['#say=%E0%A4%A', ''], ['#say=%20%0A', ''], ['#say=<b>hi</b>', '<b>hi</b>']]) {
    await page.goto('about:blank');
    await page.goto('/' + hash);
    await settled(page);
    await expect(page.getByRole('textbox')).toHaveValue(value);
  }
});

test('clearing the room empties the box too', async ({ page }) => {
  await page.getByRole('textbox').fill('sam');
  await page.getByRole('button', { name: 'clear the room' }).click();
  await expect(page.getByRole('textbox')).toHaveValue('');
  expect(await page.evaluate(() => Math.max(...room.actual))).toBe(0);
  await page.getByRole('button', { name: 'put my name back' }).click();
  await settled(page);
  expect(await overlap(page)).toBeGreaterThan(0.85);
});

test('pointing at each project turns the room into it, then back', async ({ page }) => {
  const mine = await page.evaluate(() => [...room.actual]), seen = new Set();
  const links = await page.locator('[data-shape]').all();
  expect(links.length).toBeGreaterThan(3);
  for (const link of links) {
    const before = await page.evaluate(() => room.actual.join());
    await link.hover();
    await page.waitForFunction(b => room.actual.join() !== b, before);
    await settled(page);
    expect(await overlap(page), await link.textContent()).toBeGreaterThan(0.75);
    seen.add(await page.evaluate(() => room.actual.join()));
  }
  expect(seen.size).toBe(links.length);
  await page.mouse.move(5, 5);
  await page.waitForFunction(m => room.actual.join() === m, mine.join());
});

test('a small room shows up next to a project once the real one is scrolled away', async ({ page }) => {
  const small = page.locator('canvas.small'), link = page.locator('[data-shape]').last();
  const ink = () => small.evaluate(c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some(v => v));
  const mine = await page.evaluate(() => room.actual.join());
  for (const [width, height] of [[1200, 900], [1366, 768], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    await link.evaluate(a => a.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await expect(small).toBeHidden();
    await link.hover();
    await expect(small).toBeInViewport({ ratio: 1 });
    await settled(page);
    expect(await ink()).toBe(true);
    const box = await small.boundingBox(), text = await page.locator('main').boundingBox();
    expect(box.x, 'clear of the text').toBeGreaterThan(text.x + text.width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await page.mouse.move(5, 5);
    await expect(small).toBeHidden();
  }
  // no space for it: nothing covers the text and the room stays as it was.
  await page.setViewportSize({ width: 900, height: 700 });
  await link.evaluate(a => a.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await link.hover();
  await page.waitForTimeout(300);
  await expect(small).toBeHidden();
  expect(await page.evaluate(() => room.actual.join())).toBe(mine);
});

test('the small room stays away while the real one is on screen', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 1300 });   // tall enough for the room and the projects together
  const mine = await page.evaluate(() => room.actual.join());
  await page.locator('[data-shape]').first().hover();
  await page.waitForFunction(m => room.actual.join() !== m, mine);
  await expect(page.locator('#room')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('canvas.small')).toBeHidden();
});

test('tabbing to a project works like pointing at it', async ({ page }) => {
  const mine = await page.evaluate(() => room.actual.join());
  await page.locator('.intro').getByRole('link', { name: 'twitter' }).focus();
  await page.keyboard.press('Tab');
  await page.waitForFunction(m => room.actual.join() !== m, mine);
});
