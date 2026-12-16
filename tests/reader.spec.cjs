const {test, expect} = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

// Serve the actual edition, including its service worker, on an isolated origin.
const http = require('node:http');
let server;
let origin;
test.beforeAll(async () => {
  const root = path.resolve(__dirname, '..');
  const pages = new Map();
  for (const name of fs.readdirSync(path.join(root, 'edition'))) {
    const source = fs.readFileSync(path.join(root, 'edition', name), 'utf8');
    const [, destination, body] = source.match(/^---\npermalink: (\S+)\nlayout: null\n---\n([\s\S]*)$/);
    pages.set(destination, body);
  }
  server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const file = url.pathname === '/' ? '/index.html' : url.pathname;
    const mime = {'.js':'text/javascript', '.css':'text/css', '.woff2':'font/woff2'};
    res.setHeader('Content-Type', mime[path.extname(file)] || 'text/html; charset=utf-8');
    if (pages.has(file)) return res.end(pages.get(file));
    if (file.startsWith('/assets/') && fs.existsSync(root + file)) return res.end(fs.readFileSync(root + file));
    res.writeHead(404).end();
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  origin = 'http://127.0.0.1:' + server.address().port;
});
test.afterAll(() => { server.close(); });

for (const width of [320, 390, 1024]) {
  test('reader navigation at ' + width, async ({page}) => {
    await page.setViewportSize({width, height: 844});
    await page.goto(origin + '/index.html');
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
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

test('find, save and revisit a lesson with large text', async ({page}) => {
  await page.setViewportSize({width: 320, height: 780});
  await page.goto(origin + '/index.html');
  await page.locator('#query').fill('체념');
  await expect(page.locator('article:visible strong')).toHaveText('수용');
  await page.locator('article:visible button').click();
  await page.reload();
  await page.locator('#saved').click();
  await expect(page.locator('article:visible strong')).toHaveText('수용');
  await page.locator('#size').click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.locator('article:visible a').click();
  await expect(page.locator('#size')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('figure').first()).toBeVisible();
  await page.locator('.jump a[href="#practice"]').click();
  await expect(page.locator('#practice')).toBeInViewport();
  await page.locator('.jump a[href="#timeline"]').click();
  await expect(page.locator('#timeline time').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
