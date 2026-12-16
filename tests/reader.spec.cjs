const {test, expect} = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');

// Serve the actual edition, including its service worker, on an isolated origin.
const http = require('node:http');
let server;
let origin;
let disconnected = false;
test.beforeAll(async () => {
  const root = path.resolve(__dirname, '..');
  const pages = new Map();
  for (const name of fs.readdirSync(path.join(root, 'edition'))) {
    const source = fs.readFileSync(path.join(root, 'edition', name), 'utf8');
    const [, destination, body] = source.match(/^---\npermalink: (\S+)\nlayout: null\n---\n([\s\S]*)$/);
    pages.set(destination, body);
  }
  server = http.createServer((req, res) => {
    if (disconnected) return req.socket.destroy();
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
test.afterEach(() => { disconnected = false; });
test.afterAll(() => { server.close(); });

for (const width of [320, 390, 1024]) {
  test('read every chapter and navigate at ' + width, async ({page}) => {
    await page.setViewportSize({width, height: 844});
    await page.goto(origin + '/index.html');
    const links = await page.locator('nav a').evaluateAll(items => items.map(item => item.href));
    expect(links.length).toBeGreaterThan(0);
    for (const [index, url] of links.entries()) {
      await page.locator('nav a').nth(index).click();
      await expect(page).toHaveURL(url);
      await expect(page.locator('#passage-1-1')).toBeInViewport();
      await expect(page.locator('input, button, dialog')).toHaveCount(0);
      for (const [rel, target] of [['prev', links[index - 1]], ['next', links[index + 1]]]) {
        const neighbors = await page.locator('a[rel=' + rel + ']').evaluateAll(items => items.map(a => a.href));
        expect(neighbors).toEqual(target ? [target, target] : []);
      }
      await page.locator('#timeline').click();
      await expect(page.locator('time').first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.getByRole('link', {name: '강의 목록'}).click();
      await expect(page).toHaveURL(origin + '/index.html');
    }
  });
}

test('read and change chapters without JavaScript', async ({browser}) => {
  const page = await browser.newPage({javaScriptEnabled: false});
  await page.goto(origin + '/');
  await page.locator('nav a').first().click();
  const first = page.url();
  await page.locator('.end [rel=next]').click();
  await expect(page).not.toHaveURL(first);
  await page.locator('.top [rel=prev]').click();
  await expect(page).toHaveURL(first);
  await expect(page.locator('#practice')).toBeVisible();
  await page.close();
});

test('cached chapters and old passage links work offline', async ({page, context, browserName}) => {
  await page.goto(origin + '/index.html');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  if (browserName === 'webkit') disconnected = true;
  else await context.setOffline(true);
  await page.locator('nav a').first().click();
  await page.locator('.top [rel=next]').click();
  await page.goto(page.url() + '#passage-2-1');
  await expect(page.locator('#passage-2-1')).toBeInViewport();
  await page.goto(page.url().split('#')[0] + '#lecture-comment');
  await expect(page.locator('#timeline')).toBeInViewport();
  await expect(page.locator('time').first()).toBeVisible();
});

test('copy the three-part summary, timestamp text and a video deep link', async ({page, context}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], {origin});
  await page.goto(origin + '/lectures/mind-muscle-health-20240403.html#overview');
  const read = () => page.evaluate(() => navigator.clipboard.readText());
  await page.getByRole('button', {name:'요약 전체 복사'}).click();
  const paragraphs = await page.locator('.synopsis p').allTextContents();
  expect(await read()).toEqual(['서론','본론','결론'].map((h,i) => h+'\n'+paragraphs[i]).join('\n\n'));
  await page.locator('#timeline').click();
  await page.getByRole('button', {name:'타임스탬프 전체 복사'}).click();
  const stamps = await read();
  expect(stamps).toContain('0:11 강의 구성과 두 훈련의 뜻');
  expect(stamps.split('\n').filter(line => /^\d+:/.test(line))).toHaveLength(await page.locator('time').count());
  const last = page.locator('.stamp').last();
  await last.locator('button').click();
  expect(await read()).toBe(await last.locator('a').getAttribute('href'));
  await expect(page.getByRole('status')).toContainText('영상 링크');
});

test('manual copy selects text and dismisses without leaving the page', async ({page}) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {value:undefined}));
  await page.goto(origin + '/lectures/mind-muscle-health-20240403.html#lecture-comment');
  await page.locator('.copy-link').first().click();
  const field = page.locator('dialog textarea');
  await expect(field).toHaveValue(/&t=11s$/);
  expect(await field.evaluate(el => el.selectionEnd-el.selectionStart === el.value.length)).toBe(true);
  await page.getByRole('button', {name:'닫기'}).click();
  await expect(page.locator('dialog')).toHaveCount(0);
});
