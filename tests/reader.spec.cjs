const {test, expect} = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

for (const width of [320, 390, 1024]) {
  test('reader navigation at ' + width, async ({page}) => {
    await page.setViewportSize({width, height: 844});
    await page.route('**/*.html', async route => {
      const url = new URL(route.request().url());
      const file = path.join(__dirname, '../edition', path.basename(url.pathname));
      const source = fs.readFileSync(file, 'utf8');
      expect(source).toContain('permalink: ' + url.pathname + '\n');
      await route.fulfill({contentType: 'text/html', body: source.split('---\n').slice(2).join('---\n')});
    });
    await page.goto('/index.html');
    const links = await page.locator('nav a').evaluateAll(items => items.map(item => item.href));
    expect(links.length).toBeGreaterThan(0);
    for (const url of links) {
      await page.goto(url);
      await expect(page.locator('#detail-1')).toBeVisible();
      await page.locator('#timeline summary').click();
      await expect(page.locator('time').first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });
}
