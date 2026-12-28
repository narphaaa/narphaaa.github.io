import AxeBuilder from '@axe-core/playwright';
import { test, expect, settled, overlap } from './util.mjs';

for (const path of ['/', '/seeing-with-radio/', '/not/a/page']) test(`${path} has no accessibility problems or sideways scroll`, async ({ page }) => {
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

test('the radio page opens from home, and adding radios brings the word out', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'seeing people with radio' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('seeing people with radio');
  await settled(page);
  expect(await page.evaluate(() => room.radios)).toBe(12);
  expect(await overlap(page)).toBeLessThan(0.6);
  await page.getByRole('slider').fill('72');
  await expect(page.locator('#count')).toHaveText('72 radios');
  await settled(page);
  expect(await overlap(page)).toBeGreaterThan(0.85);
  await page.getByRole('link', { name: 'nathan', exact: true }).click();
  await expect(page).toHaveTitle('nathan');
});

test('github and twitter are easy to find on every page', async ({ page }) => {
  for (const [path, places] of [['/', ['.intro', 'footer']], ['/seeing-with-radio/', ['footer']]]) {
    await page.goto(path);
    for (const place of places) for (const [name, href] of [['github narphaaa', 'https://github.com/narphaaa'], ['twitter @narphaaa', 'https://x.com/narphaaa']]) {
      const link = page.locator(place).getByRole('link', { name, exact: true });
      await expect(link).toHaveAttribute('href', href);
      expect((await link.boundingBox()).height, 'big enough to tap').toBeGreaterThanOrEqual(24);
      expect((await link.locator('svg').boundingBox()).width).toBeGreaterThan(16);
    }
  }
});

test('the arrows go through every mountain photo and round again', async ({ page }) => {
  await page.goto('/');
  for (const [name, total] of [['lake district', 3], ['snowdon', 3], ['lion rock', 2]]) {
    const card = page.locator('.climbed figure', { hasText: name }), next = card.getByRole('button', { name: 'next photo' });
    await expect(card.locator('img')).toHaveCount(total);
    await next.scrollIntoViewIfNeeded();
    for (let k = 0; k <= total; k++) {
      const img = card.locator('img').nth(k % total);
      await expect(card.locator('.count')).toHaveText(`${k % total + 1}/${total}`);
      await expect(img).toBeInViewport({ ratio: 0.5 });
      await expect.poll(() => img.evaluate(i => Math.abs(i.getBoundingClientRect().left - i.parentElement.getBoundingClientRect().left))).toBeLessThan(2);
      await expect.poll(() => img.evaluate(i => i.complete && i.naturalWidth)).toBeGreaterThan(0);
      const [real, claimed, shown] = await img.evaluate(i => [i.naturalWidth / i.naturalHeight, i.getAttribute('width') / i.getAttribute('height'), i.clientWidth / i.clientHeight]);
      expect(claimed).toBeCloseTo(real, 2);
      expect(shown).toBeCloseTo(real, 1);
      await next.click();
    }
    await card.getByRole('button', { name: 'previous photo' }).click();
    await expect(card.locator('.count')).toHaveText(`1/${total}`);
  }
});

test('clicking fast or swiping keeps the photo count right', async ({ page }) => {
  await page.goto('/');
  const card = page.locator('.climbed figure').first(), next = card.getByRole('button', { name: 'next photo' });
  await next.scrollIntoViewIfNeeded();
  await next.evaluate(b => { b.click(); b.click(); });
  await expect(card.locator('.count')).toHaveText('3/3');
  await page.waitForTimeout(900);
  await expect(card.locator('.count')).toHaveText('3/3');
  // clicks landing at every point of the slide and the snap after it.
  const at = () => card.locator('.track').evaluate(t => t.scrollLeft / t.clientWidth);
  let want = 2;
  for (const gap of [30, 90, 150, 210, 270, 330, 390, 450, 510, 600, 700]) {
    await next.evaluate(b => b.click());
    want = (want + 1) % 3;
    await page.waitForTimeout(gap);
  }
  await expect.poll(at).toBe(want);   // exactly, so no edge of the next photo shows
  await expect(card.locator('.count')).toHaveText(`${want + 1}/3`);
  await card.locator('.track').evaluate(t => t.scrollTo({ left: t.clientWidth, behavior: 'instant' }));
  await expect(card.locator('.count')).toHaveText('2/3');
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
