import AxeBuilder from '@axe-core/playwright';
import { test, expect, settled } from './util.mjs';

for (const path of ['/', '/not/a/page']) test(`${path} has no accessibility problems or sideways scroll`, async ({ page }) => {
  await page.goto(path);
  await settled(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(v => `${v.id}: ${v.nodes[0].html}`)).toEqual([]);
});

test('no sideways scroll on a very small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 600 });
  await page.goto('/');
  await settled(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('kitty is folded away and opens', async ({ page }) => {
  await page.goto('/');
  const links = page.locator('section', { has: page.getByRole('heading', { name: 'kitty' }) }).getByRole('link');
  await expect(links).toHaveCount(0);
  await page.getByText('a terminal, 42 fixes').click();
  await expect(links).toHaveCount(42);
});

test('a wrong address gives a 404', async ({ page }) => {
  const r = await page.goto('/nope');
  expect(r.status()).toBe(404);
  await settled(page);
  await page.getByRole('link', { name: 'go home' }).click();
  await expect(page).toHaveTitle('nathan');
});

test('without JavaScript the page still reads properly', async ({ browser }) => {
  const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
  await page.goto('/');
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.locator('#room')).toBeHidden();
  await expect(page.getByRole('link', { name: 'locus' })).toBeVisible();
  await page.context().close();
});

test('previews, icon and font are all there', async ({ page, request }) => {
  await page.goto('/');
  const image = await page.locator('meta[property="og:image"]').getAttribute('content');
  for (const path of [new URL(image).pathname, '/icon.svg', '/fonts/atkinson-hyperlegible-next.woff2', '/robots.txt', '/sitemap.xml']) expect((await request.get(path)).status(), path).toBe(200);
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.fonts.check('16px "Atkinson Hyperlegible Next"') && [...document.fonts].some(f => f.status === 'loaded'))).toBe(true);
});

test('the page sits in the middle of a big screen and the buttons stay on one line', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  await page.goto('/');
  const box = await page.locator('#room').boundingBox();
  expect(Math.abs(box.x - (1920 - box.x - box.width))).toBeLessThan(20);
  const height = () => page.locator('.controls').evaluate(e => e.offsetHeight), before = await height();
  await page.getByRole('textbox').fill('sam');
  await expect(page.locator('#sign')).toBeVisible();
  expect(await height()).toBe(before);
});
