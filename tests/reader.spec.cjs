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
  await page.locator('article:visible [data-save]').click();
  await page.reload();
  await page.locator('#saved').click();
  await expect(page.locator('article:visible strong')).toHaveText('수용');
  await page.evaluate(() => { document.documentElement.style.fontSize = '120%'; });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.locator('article:visible > a').click();
  await expect(page.locator('[data-save]')).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(() => { document.documentElement.style.fontSize = '120%'; });
  await expect(page.locator('figure').first()).toBeVisible();
  await page.locator('.jump a[href="#practice"]').click();
  await expect(page.locator('#practice')).toBeInViewport();
  await page.locator('.jump a[href="#lecture-comment"]').click();
  await expect(page.locator('#timeline time').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('copy every lesson as chronological YouTube chapters', async ({page}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {value: {
      writeText: async text => { window.copied = text; }
    }});
  });
  await page.goto(origin + '/index.html');
  const urls = await page.locator('nav a').evaluateAll(items => items.map(a => a.href));
  for (const url of urls) {
    await page.goto(url);
    await page.locator('#copy-times').click();
    const text = await page.evaluate(() => window.copied);
    const stamps = text.split('\n').map(line => {
      expect(line).toMatch(/^\d+:\d\d(:\d\d)? .+/);
      return line.split(' ')[0].split(':').reduce((sum, n) => sum * 60 + Number(n), 0);
    });
    expect(stamps).toEqual([...new Set(stamps)].sort((a,b) => a-b));
    expect(text.length).toBeLessThan(10000);
  }
});

test('reader rail, disclosure, and back to top on a phone', async ({page}) => {
  await page.setViewportSize({width: 393, height: 852});
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.goto(origin + '/index.html');
  await page.locator('nav a').first().click();
  await page.addStyleTag({content: ':root { --safe-top: 59px }'});
  const top = page.getByRole('button', {name: '맨 위로 가기'});
  await expect(top).toBeHidden();
  await page.locator('#detail-3').evaluate(el => el.scrollIntoView());
  await expect(top).toBeVisible();
  await expect(page.locator("header a")).toBeInViewport();
  expect(await page.locator('#progress').boundingBox()).toMatchObject({x:16, y:119, width:361});
  const fraction = () => page.locator('#progress').evaluate(el => Number(el.style.getPropertyValue('--fraction')));
  await expect.poll(fraction).toBeGreaterThan(0);
  const before = await fraction();
  await page.locator('#timeline').evaluate(el => { el.open = true; });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  expect(await fraction()).toBeCloseTo(before);
  await top.click();
  await expect(top).toBeHidden();
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test('search sections and restore hidden bars after reload', async ({page}) => {
  await page.goto(origin + '/index.html');
  await page.locator('[data-panel=search]').click();
  await page.locator('#find').fill('체념');
  await page.locator('#results a').filter({hasText: '수용과 체념'}).click();
  await expect(page).toHaveURL(/ZCty0wvogDo.html#detail-2$/);
  const settings = page.locator('[data-panel=settings]');
  await settings.click();
  await page.locator('#show-header').uncheck();
  await page.locator('#show-dock').uncheck();
  await page.locator('#dismiss').click();
  await page.reload();
  await expect(page.locator('header')).toBeHidden();
  await expect(page.locator('[data-panel=home]')).toBeHidden();
  await settings.click();
  await page.locator('#show-dock').check();
  await page.locator('#show-header').check();
  await page.locator('#dismiss').click();
  await expect(page.locator('header')).toBeVisible();
  await expect(page.locator('[data-panel=home]')).toBeVisible();
});

test('resume shows the last section and returns to it', async ({page}) => {
  await page.setViewportSize({width: 320, height: 740});
  await page.goto(origin + '/index.html');
  const card = page.locator('#resume');
  await expect(card).toBeHidden();
  await page.locator('nav a').first().click();
  const section = page.locator('#detail-3');
  const title = await section.textContent();
  await section.evaluate(el => el.scrollIntoView());
  await expect.poll(() => page.evaluate(() => localStorage.getItem('reader-position'))).toMatch(/#detail-3$/);
  await page.locator('[data-panel=home]').click();
  await expect(card.locator('strong')).toHaveText(title);
  await expect(card.locator('b')).toContainText('3 /');
  await card.click();
  await expect(section).toBeInViewport();
});

test('mobile search stays usable with a short visible viewport', async ({page}) => {
  await page.setViewportSize({width: 320, height: 740});
  await page.goto(origin + '/index.html');
  await page.locator('[data-panel=search]').click();
  await expect(page.locator('#find')).toBeFocused();
  // Model the space left for the page while the mobile keyboard is open.
  await page.setViewportSize({width: 320, height: 280});
  const panel = page.locator('#panel');
  const box = await panel.boundingBox();
  expect(box.y + box.height).toBeLessThanOrEqual(280);
  await panel.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await expect(page.locator('#find')).toBeInViewport();
  await page.locator('#find').fill('체념');
  await page.locator('#results a').filter({hasText: '수용과 체념'}).click();
  await expect(page).toHaveURL(/ZCty0wvogDo.html#detail-2$/);
});

test('home results jump to the matching section and keep the list filters', async ({page}) => {
  await page.setViewportSize({width: 360, height: 760});
  await page.goto(origin + '/index.html');
  const input = page.locator('#query');
  await input.fill('체념');
  const hit = page.locator('.matches a').first();
  const hash = await hit.evaluate(a => a.hash);
  await hit.click();
  await expect(page.locator(hash)).toBeInViewport();
  await page.locator('main .tools a').click();
  await expect(input).toHaveValue('체념');
  await expect(hit).toBeVisible();
  await page.locator('#clear-resume').click();
  await page.reload();
  await expect(page.locator('#resume')).toBeHidden();
});

test('open the current chapter, jump to timestamps and enlarge text offline', async ({page, context, browserName}) => {
  await page.setViewportSize({width: 320, height: 720});
  await page.goto(origin + '/index.html');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  // WebKit's emulated offline mode blocks navigation before the worker responds.
  // Drop the server connection instead, leaving the cache as the only source.
  if (browserName === 'webkit') disconnected = true;
  else await context.setOffline(true);
  await page.locator('nav a').first().click();
  await page.evaluate(() => document.fonts.ready);
  const heading = page.locator('#detail-3');
  await heading.evaluate(el => el.scrollIntoView());
  // Click the sticky control where it is, without Playwright centering it first.
  const y = await page.evaluate(() => scrollY);
  const box = await page.locator('#contents').boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  expect(await page.evaluate(() => scrollY)).toBe(y);
  await expect(page.locator('#chapters [aria-current]')).toHaveText(await heading.textContent());
  await page.locator('#chapters a[href="#lecture-comment"]').click();
  await expect(page.locator('#timeline time').first()).toBeVisible();
  const font = () => page.locator('#lecture-detail p').first().evaluate(el => parseFloat(getComputedStyle(el).fontSize));
  const before = await font();
  await page.locator('[data-panel=settings]').click();
  await page.locator('button[data-size=large]').click();
  await page.locator('#dismiss').click();
  await page.reload();
  expect(await font()).toBeGreaterThan(before);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('find a phrase in the manuscript from the list and from the reading panel', async ({page}) => {
  await page.setViewportSize({width: 360, height: 780});
  await page.goto(origin + '/index.html');
  const term = '퀸틸리아누스';
  await page.locator('#query').fill(term);
  const result = page.locator('.matches a').first();
  await expect(result.locator('mark')).toHaveText(term);
  const id = await result.evaluate(a => a.hash);
  await result.click();
  await expect(page.locator(id)).toContainText(term);
  await expect(page.locator(id)).toBeInViewport();
  await page.locator('[data-panel=search]').click();
  await page.locator('#find').fill(term);
  await expect(page.locator('#results mark').first()).toHaveText(term);
  await page.locator('#results mark').first().click();
  await expect(page.locator('#panel')).toBeHidden();
  await expect(page.locator(id)).toBeInViewport();
});

test('undo removing a saved card and the resume shortcut', async ({page}) => {
  await page.goto(origin + '/index.html');
  const first = page.locator('article').first();
  await first.locator('[data-save]').click();
  await page.locator('#saved').click();
  await first.locator('[data-save]').click();
  await expect(first).toBeHidden();
  await page.locator('.undo button').click();
  await expect(first).toBeVisible();
  await first.locator('a').click();
  await page.locator('#detail-3').evaluate(el => el.scrollIntoView());
  await expect.poll(() => page.evaluate(() => localStorage.getItem('reader-position'))).toMatch(/#detail-3$/);
  await page.locator('[data-panel=home]').click();
  await page.locator('#clear-resume').click();
  await expect(page.locator('#resume')).toBeHidden();
  await page.locator('.undo button').click();
  await expect(page.locator('#resume')).toHaveAttribute('href', /#detail-3$/);
});

test('resizing keeps the reading paragraph and returning to top preserves resume', async ({page}) => {
  await page.setViewportSize({width: 390, height: 760});
  await page.goto(origin + '/index.html');
  await page.locator('nav a').first().click();
  await page.evaluate(() => document.fonts.ready);
  const paragraph = page.locator('#detail-3 + p');
  await paragraph.evaluate(el => el.scrollIntoView());
  await expect.poll(() => page.evaluate(() => localStorage.getItem('reader-position'))).toMatch(/#detail-3$/);
  const before = await paragraph.boundingBox();
  await page.locator('[data-panel=settings]').click();
  await page.locator('button[data-size=large]').click();
  await page.locator('#dismiss').click();
  const after = await paragraph.boundingBox();
  expect(Math.abs(after.y - before.y)).toBeLessThan(4);
  const top = await page.locator('#back-top').boundingBox();
  await page.mouse.click(top.x + top.width / 2, top.y + top.height / 2);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  expect(await page.evaluate(() => localStorage.getItem('reader-position'))).toMatch(/#detail-3$/);
});

test('heading search survives an unavailable manuscript index without repeated requests', async ({page}) => {
  await page.goto(origin + '/index.html');
  await page.evaluate(() => {
    const fetch = window.fetch.bind(window);
    window.attempts = 0;
    window.fetch = (input, options) => {
      if (String(input).includes('reader-index.json')) {
        window.attempts++;
        return Promise.reject(new Error('unavailable'));
      }
      return fetch(input, options);
    };
  });
  await page.locator('#query').fill('체념');
  await expect(page.locator('#count')).toContainText('본문 제외');
  await expect(page.locator('.matches a').first()).toContainText('체념');
  expect(await page.evaluate(() => window.attempts)).toBe(1);
});
