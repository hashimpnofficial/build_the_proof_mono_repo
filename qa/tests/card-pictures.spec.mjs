import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test, expect } from '@playwright/test';
import { root } from './helpers.mjs';

// A proof's card shows the whole picture, whatever its shape. The demo pictures all fit the card, so these use
// a tall and a wide one. Only the app's own stylesheet is needed, not a running app.
const picture = (width, height) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#1a73e8"/></svg>`);
const shapes = [['tall', 1122, 1402], ['very tall', 400, 2000], ['wide', 1918, 876]];

for (const [name, stylesheet, cover] of [
  ['Find Talent', 'company/app/hiring.css', 'talent-proof-cover'],
  ['builder profile', 'proof-builder/app/profile.css', 'sp-work-picture'],
]) {
  test(`${name}: a card never cuts off its picture`, async ({ page }) => {
    await page.setContent(`<style>${readFileSync(resolve(root, stylesheet), 'utf8')}</style>`
      + shapes.map(([, width, height]) => `<div style="width:260px"><a class="${cover}"><img alt="" src="${picture(width, height)}"></a></div>`).join(''));
    const images = page.locator(`.${cover} img`);
    await expect.poll(() => images.evaluateAll(all => all.every(img => img.naturalWidth > 0))).toBe(true);
    for (const [index, [shape]] of shapes.entries()) {
      const sizes = await images.nth(index).evaluate(img => ({ fit: getComputedStyle(img).objectFit, picture: img.getBoundingClientRect().height, card: img.parentElement.getBoundingClientRect().height }));
      expect(sizes.fit, shape).toBe('contain');
      expect(sizes.picture, `${shape} picture against its card`).toBeLessThanOrEqual(sizes.card + 0.5);
    }
  });
}
