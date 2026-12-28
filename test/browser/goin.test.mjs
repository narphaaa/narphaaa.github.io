import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './util.mjs';

const card = (page, name) => page.locator('.climbed figure', { hasText: name });
const inside = page => page.getByRole('dialog');
const rest = page => page.waitForFunction(() => inside.asleep && inside.open === 1);
const state = page => page.evaluate(() => ({ open: inside.open, walked: inside.walked, look: inside.look, wide: inside.wide }));
async function goIn(page, name = 'lake district') {
  await page.goto('/');
  await card(page, name).scrollIntoViewIfNeeded();
  await card(page, name).getByRole('button', { name: 'go in' }).click();
  await expect(inside(page)).toBeVisible();
}
test.use({ viewport: { width: 640, height: 420 } });   // small, so it's quick without a graphics card

test('going in fills the screen and walks forward, and esc brings you back', async ({ page }) => {
  await goIn(page);
  await expect(page.getByText('move to look around')).toBeAttached();
  await rest(page);
  expect((await state(page)).walked).toBeCloseTo(0.68, 2);
  await expect.poll(async () => (await state(page)).wide, 'the sharp one gets swapped in').toBe(1600);
  const { width, height } = await page.locator('.inside canvas').boundingBox();
  expect([width, height]).toEqual([640, 420]);
  const { violations } = await new AxeBuilder({ page }).include('.inside').analyze();
  expect(violations.map(v => `${v.id}: ${v.nodes[0].html}`)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(inside(page)).toBeHidden();
  await expect(card(page, 'lake district').getByRole('button', { name: 'go in' })).toBeFocused();
});

test('looking around and scrolling change what you see', async ({ page }) => {
  await goIn(page);
  await rest(page);
  const look = async () => (await page.screenshot({ clip: { x: 200, y: 120, width: 240, height: 180 } })).toString('base64');
  const first = await look();
  await page.mouse.move(600, 210);
  await expect.poll(async () => (await state(page)).look[0]).toBeGreaterThan(0.8);
  await rest(page);
  const second = await look();
  expect(second).not.toBe(first);
  await page.mouse.wheel(0, -3000);
  await expect.poll(async () => (await state(page)).walked).toBe(1);
  await page.mouse.wheel(0, 9000);
  await expect.poll(async () => (await state(page)).walked).toBe(0);
  await rest(page);
  expect(await look()).not.toBe(second);
  expect(await page.evaluate(() => scrollY), 'the page behind stays put').toBeGreaterThan(0);
  await page.getByRole('button', { name: 'go back' }).click();
  await expect(inside(page)).toBeHidden();
});

test('clicking the photo goes in, clicking again comes out', async ({ page }) => {
  await page.goto('/');
  const photo = card(page, 'snowdon').locator('img').first();
  await photo.scrollIntoViewIfNeeded();
  await photo.click({ position: { x: 40, y: 40 } });
  await expect(inside(page)).toBeVisible();
  await rest(page);
  await page.mouse.click(300, 200);
  await expect(inside(page)).toBeHidden();
});

test('it works from the keyboard', async ({ page }) => {
  await page.goto('/');
  await card(page, 'lion rock').getByRole('button', { name: 'go in' }).press('Enter');
  await expect(page.getByText('arrow keys to look around')).toBeAttached();
  await rest(page);
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowDown');
  await expect.poll(async () => (await state(page)).look).toEqual([0.5, 0.25]);
  for (let i = 0; i < 4; i++) await page.keyboard.press('+');
  await expect.poll(async () => (await state(page)).walked).toBe(1);
  await page.keyboard.press('-');
  await expect.poll(async () => (await state(page)).walked).toBeCloseTo(0.88, 3);
});

test('with reduced motion it just opens, and the mouse does not move it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await goIn(page);
  const before = await state(page);
  expect(before.open).toBe(1);
  await page.mouse.move(600, 100);
  await page.waitForTimeout(300);
  expect(await state(page)).toEqual({ ...before, wide: expect.any(Number) });
  await page.keyboard.press('Escape');
  await expect(inside(page)).toBeHidden();
});

test('photos you cannot go in do not offer it', async ({ page }) => {
  await page.goto('/');
  const lakes = card(page, 'lake district'), button = lakes.getByRole('button', { name: 'go in' }), next = lakes.getByRole('button', { name: 'next photo' });
  await next.scrollIntoViewIfNeeded();
  await expect(button).toBeVisible();
  await next.click();
  await expect(button).toBeHidden();
  await lakes.locator('img').nth(1).click({ position: { x: 40, y: 40 } });
  await next.click();
  await expect(button).toBeVisible();
  await expect(inside(page)).toHaveCount(0);
});

test('a missing file leaves the page alone', async ({ page }) => {
  await page.route('**/photos/depth/**', r => r.fulfill({ status: 404 }));
  await page.goto('/');
  const button = card(page, 'snowdon').getByRole('button', { name: 'go in' });
  const asked = page.waitForResponse(/photos\/depth/);
  await button.click();
  await asked;
  await page.waitForTimeout(200);
  await expect(inside(page)).toHaveCount(0);
  await page.unroute('**/photos/depth/**');
});

test('without 3D the photos are just photos', async ({ page }) => {
  await page.addInitScript(() => { delete window.WebGL2RenderingContext; });
  await page.goto('/');
  await expect(page.locator('.in').first()).toBeHidden();
  await expect(card(page, 'snowdon').getByRole('button', { name: 'next photo' })).toBeVisible();
});
