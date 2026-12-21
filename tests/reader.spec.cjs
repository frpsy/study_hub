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
    const mime = {'.js':'text/javascript', '.css':'text/css', '.woff2':'font/woff2',
      '.png':'image/png', '.webp':'image/webp', '.svg':'image/svg+xml',
      '.webmanifest':'application/manifest+json'};
    res.setHeader('Content-Type', mime[path.extname(file)] || 'text/html; charset=utf-8');
    if (file === '/manifest.webmanifest') return res.end(fs.readFileSync(root + file));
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
      await expect(page.getByRole('navigation')).toHaveCount(1);
      await expect(page.getByRole('link', {name:'강의 목록'})).toHaveCount(1);
      for (const [rel, target] of [['prev', links[index - 1]], ['next', links[index + 1]]]) {
        const neighbors = await page.locator('a[rel=' + rel + ']').evaluateAll(items => items.map(a => a.href));
        expect(neighbors).toEqual(target ? [target] : []);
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

test('jump to the summary twice and return to the title', async ({page}) => {
  await page.setViewportSize({width: 320, height: 680});
  await page.goto(origin + '/');
  await page.locator('nav a').first().click();
  const jump = page.getByRole('link', {name: '핵심 요약', exact: true});
  for (let visit = 0; visit < 2; visit++) {
    await jump.click();
    await expect(page.locator('.synopsis h3').first()).toBeInViewport();
    await page.locator('#overview').click();
    await expect(page.locator('.synopsis')).toBeHidden();
  }
  await page.getByRole('link', {name: '맨 위로'}).click();
  await expect(page.locator('h1')).toBeInViewport();
});

test('read and change chapters without JavaScript', async ({browser}) => {
  const page = await browser.newPage({javaScriptEnabled: false});
  await page.goto(origin + '/');
  await page.locator('nav a').first().click();
  const first = page.url();
  await page.locator('.top [rel=next]').click();
  await expect(page).not.toHaveURL(first);
  await page.locator('.top [rel=prev]').click();
  await expect(page).toHaveURL(first);
  await expect(page.locator('#practice')).toBeVisible();
  await page.locator('.byline .jump').click();
  await expect(page.locator('#overview')).toBeInViewport();
  await page.locator('.return-top').click();
  await expect(page.locator('h1')).toBeInViewport();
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

const fullAudit = process.env.DESIGN_FULL === '1';
const widths = fullAudit ? [320, 390, 768, 1280] : [390];
for (const width of widths) {
  test('design-audit DA-001 layout and accessibility ' + width, async ({page}, info) => {
    test.setTimeout(180000);
    await page.setViewportSize({width, height: 844});
    const reports = [];
    for (const theme of fullAudit ? ['light','dark'] : ['light']) {
      await page.emulateMedia({colorScheme: theme, reducedMotion: 'reduce'});
      await page.goto(origin + '/');
      for (const stage of ['home','article','summary','timeline']) {
        if (stage === 'article') await page.locator('nav a').first().click();
        if (stage === 'summary') await page.locator('#overview').click();
        if (stage === 'timeline') {
          await page.locator('#overview').click();
          await page.locator('#timeline').click();
          await expect(page.locator('.copy-all').last()).toBeVisible();
        }
        if (stage === 'home' || stage === 'article') {
          await page.addScriptTag({path: require.resolve('axe-core/axe.min.js')});
        } else {
          await page.locator('details[open]').evaluate(el => el.scrollIntoView());
        }
        await page.evaluate(() => document.fonts.ready);
        const id = theme + '-' + stage;
        await page.screenshot({path: info.outputPath(id + '.png'), fullPage: stage === 'home'});
        const result = await page.evaluate(async () => {
          const scan = await window.axe.run();
          return {overflow: document.documentElement.scrollWidth - innerWidth,
            violations: scan.violations, review: scan.incomplete.map(({id,nodes}) => ({id, targets: nodes.map(node => node.target)}))};
        });
        reports.push({id, ...result});
        expect.soft(result.violations.map(v => v.id), 'DA-002 ' + id)
          .not.toContain('landmark-complementary-is-top-level');
        expect.soft(result.overflow, id).toBeLessThanOrEqual(1);
        expect.soft(result.violations.filter(v => ['critical','serious'].includes(v.impact))
          .map(v => v.id), id).toEqual([]);
      }
    }
    fs.writeFileSync(info.outputPath('axe.json'), JSON.stringify(reports,null,2));
  });
}

if (fullAudit) test('design-audit Lighthouse', async ({}, info) => {
  test.setTimeout(240000);
  const run = require('node:util').promisify(require('node:child_process').execFile);
  const out = info.outputPath('lighthouse.json');
  await run('npx', ['--yes','lighthouse@12.8.2',origin + '/','--quiet',
    '--only-categories=performance,accessibility,best-practices',
    '--chrome-flags=--headless','--output=json','--output-path='+out],
    {timeout: 210000});
  const report = JSON.parse(fs.readFileSync(out));
  expect(report.runtimeError).toBeFalsy();
  for (const item of Object.values(report.categories)) console.log(item.id, item.score);
});
