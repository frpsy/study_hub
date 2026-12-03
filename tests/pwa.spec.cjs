const {test,expect}=require('@playwright/test');
const version=require('../build-info.json').version;
test('PWA manifest, scoped paths and iPhone metadata are valid',async({page,request})=>{
  await page.goto('/index.html');
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href','manifest.webmanifest');
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content',/viewport-fit=cover/);
  await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content','yes');
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('sizes','180x180');
  const response=await request.get('/manifest.webmanifest');
  expect(response.ok()).toBe(true);
  const manifest=await response.json();
  expect(manifest.display).toBe('standalone');
  expect(manifest.id).toBe('/study_hub/');
  expect(manifest.scope).toBe('./');
  expect(manifest.start_url).toBe('./index.html');
  expect(manifest.icons.some(i=>i.sizes==='512x512' && i.purpose==='any')).toBe(true);
  for(const path of ['/assets/apple-touch-icon.png','/assets/icon-512.png','/offline.html']){
    expect((await request.get(path)).ok()).toBe(true);
  }
});
test('auto, manual dark and light theme persist across lectures and desktop',async({browser})=>{
  for(const width of [390,768,1280]){
    const context=await browser.newContext({viewport:{width,height:850},colorScheme:'dark'});
    const page=await context.newPage();
    await page.goto('/index.html');
    await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme-mode','auto');
    const dark=await page.locator('body').evaluate(e=>getComputedStyle(e).backgroundColor);
    await page.locator('.appearance-toggle').click();
    await expect(page.locator('[data-theme-choice=auto]')).toHaveAttribute('aria-pressed','true');
    await page.locator('[data-theme-choice=light]').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme','light');
    await expect(page.locator('[data-theme-choice=light]')).toHaveAttribute('aria-pressed','true');
    const light=await page.locator('body').evaluate(e=>getComputedStyle(e).backgroundColor);
    expect(light).not.toBe(dark);
    await page.goto('/lectures/affirmation-20261101.html');
    await expect(page.locator('html')).toHaveAttribute('data-theme','light');
    await page.locator('.appearance-toggle').click();
    await page.locator('[data-theme-choice=dark]').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
    const widths=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    expect(widths).toBeLessThanOrEqual(1);
    await page.locator('.appearance-toggle').click();
    await page.locator('[data-theme-choice=auto]').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme-mode','auto');
    await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
    await context.close();
  }
});
test('system appearance changes and keyboard operation remain accessible',async({browser})=>{
  const context=await browser.newContext({viewport:{width:1280,height:820},colorScheme:'light'});
  const page=await context.newPage();
  await page.goto('/lectures/affirmation-20261101.html');
  await expect(page.locator('html')).toHaveAttribute('data-theme','light');
  await page.emulateMedia({colorScheme:'dark'});
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  const toggle=page.locator('.appearance-toggle');
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(toggle).toHaveAttribute('aria-expanded','true');
  await page.locator('[data-theme-choice=light]').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','light');
  await page.keyboard.press('Escape');
  await expect(toggle).toHaveAttribute('aria-expanded','false');
  await expect(toggle).toBeFocused();
  await context.close();
});
test('standalone screen does not overflow and offline fallback is available',async({browser})=>{
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const page=await context.newPage();
  await page.addInitScript(()=>{Object.defineProperty(navigator,'standalone',{value:true,configurable:true})});
  await page.goto('/index.html');
  await expect(page.locator('html')).toHaveAttribute('data-standalone','true');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  await page.goto('/offline.html');
  await expect(page.getByRole('heading',{name:'인터넷에 연결되지 않았습니다'})).toBeVisible();
  await expect(page.locator('.appearance-toggle')).toBeVisible();
  await context.close();
});
test('service worker caches lecture library and app shell for offline reading',async({browser})=>{
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'allow'});
  const page=await context.newPage();
  await page.goto('/index.html');
  const precache=await page.evaluate(async(version)=>{
    await navigator.serviceWorker.ready;
    const cachesList=await caches.keys();
    const name=cachesList.find(n=>n.includes('study-home-static-'+version));
    if(!name)return {name:null,lecture:false,theme:false};
    const cache=await caches.open(name);
    const url=p=>new URL(p,location.href).href;
    return {name,lecture:!!(await cache.match(url('lectures/affirmation-20261101.html'))),theme:!!(await cache.match(url('assets/theme.js')))};
  },version);
  expect(precache.name).toBeTruthy();
  expect(precache.lecture).toBe(true);
  expect(precache.theme).toBe(true);
  await context.setOffline(true);
  if(browser.browserType().name()==='webkit'){
    // Playwright's Linux WebKit can throw an internal error on offline page.goto.
    // Verify the same cached document bytes through CacheStorage; Chromium tests navigation.
    const cached=await page.evaluate(async()=>{
      const cache=await caches.open((await caches.keys()).find(x=>x.startsWith('study-home-static-')));
      const result=await cache.match(new URL('lectures/affirmation-20261101.html',location.href));
      return result?.ok && (await result.text()).includes('자기확언');
    });
    expect(cached).toBe(true);
  }else{
    await page.goto('/lectures/affirmation-20261101.html');
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme',/^(dark|light)$/);
  }
  await context.close();
});

test('all lecture pages share the header panel and restore all appearance settings',async({page})=>{
  test.setTimeout(60000);
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(()=>localStorage.setItem('study-site-accent','blue'));
  await page.goto('/index.html');
  await page.locator('.appearance-toggle').click();
  await page.locator('[data-theme-choice=dark]').click();
  await page.locator('.text-size[data-text-size=lg]').click();
  for(const row of require('../lectures.json')){
    await page.goto('/lectures/'+row.id+'.html');
    const root=page.locator('html');
    await expect(root).toHaveAttribute('data-theme','dark');
    await expect(root).not.toHaveAttribute('data-accent',/./);
    await expect(root).toHaveAttribute('data-text-size','lg');
    await expect(page.locator('.site-footer button')).toHaveCount(0);
    const readingSurfaces=await page.evaluate(()=>{
      // 색 값은 고정하지 않는다. 읽기 면이 지금 테마의 --surface를 쓰는지만 본다.
      const probe=document.body.appendChild(document.createElement('div'));probe.style.backgroundColor='var(--surface)';
      const expected=[getComputedStyle(probe).backgroundColor];probe.remove();
      return [...document.querySelectorAll('.practice-list>li,.detail-body blockquote,.timeline-preview')]
        .filter(el=>el.getClientRects().length>0)
        .every(el=>expected.includes(getComputedStyle(el).backgroundColor));
    });
    expect(readingSurfaces,row.id).toBe(true);
    const toggle=page.locator('.site-header .appearance-toggle');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded','true');
    await expect(page.locator('#appearance-panel')).toBeVisible();
    await expect(page.locator('#appearance-panel')).not.toContainText('강조 색');
    const panel=await page.locator('#appearance-panel').boundingBox();
    expect(panel.x).toBeGreaterThanOrEqual(0);
    expect(panel.x+panel.width).toBeLessThanOrEqual(390);
    await page.mouse.click(5,200);
    await expect(toggle).toHaveAttribute('aria-expanded','false');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  }
});

test('online navigation rejects a stale cached header and offline still reads the page',async({browser})=>{
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'allow'});
  const page=await context.newPage();
  await page.goto('/index.html');
  await page.evaluate(async()=>{
    await navigator.serviceWorker.ready;
    const registration=await navigator.serviceWorker.getRegistration();
    await registration.update();
  });
  await page.reload();
  await expect(page.locator('.site-header .appearance-toggle')).toHaveCount(1);
  await expect(page.locator('.site-footer button')).toHaveCount(0);
  await page.evaluate(async()=>{
    const key=(await caches.keys()).find(k=>k.startsWith('study-home-static-'));
    const cache=await caches.open(key);
    const stale='<!doctype html><html><body><header class="site-header"><button data-theme-toggle>OLD HEADER BUTTON</button></header><main>old offline document</main></body></html>';
    await cache.put(new URL('index.html',location.href),new Response(stale,{headers:{'Content-Type':'text/html;charset=UTF-8'}}));
  });
  await page.goto('/index.html?check=online-first');
  await expect(page.locator('.site-header .appearance-toggle')).toHaveCount(1);
  await expect(page.locator('.site-footer button')).toHaveCount(0);
  await expect(page.locator('h1')).toHaveText('강의 요약');
  const freshCached=await page.evaluate(async()=>{
    const key=(await caches.keys()).find(k=>k.startsWith('study-home-static-'));
    const cache=await caches.open(key);
    const response=await cache.match(new URL('index.html',location.href));
    return response ? (await response.text()).includes('OLD HEADER BUTTON') : true;
  });
  expect(freshCached).toBe(false);
  await context.setOffline(true);
  if(browser.browserType().name()==='webkit'){
    // Linux Playwright WebKit errors on page.goto while offline; verify fresh cached bytes.
    const cached=await page.evaluate(async()=>{
      const key=(await caches.keys()).find(k=>k.startsWith('study-home-static-'));
      const response=await (await caches.open(key)).match(new URL('index.html',location.href));
      return response ? (await response.text()).includes('<h1 class="home-title">강의 요약</h1>') : false;
    });
    expect(cached).toBe(true);
  }else{
    await page.goto('/index.html');
    await expect(page.locator('h1')).toHaveText('강의 요약');
  }
  await context.close();
});

test('Material color roles stay consistent and readable in light and dark',async({browser})=>{
  const contrast=(foreground,background)=>{
    const luminance=color=>{
      const channels=color.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>{
        v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
      });
      return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722;
    };
    const a=luminance(foreground),b=luminance(background);
    return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
  };
  for(const theme of ['light','dark']){
    // reducedMotion: 누른 직후 색을 읽으므로 .16초 색 전환을 끈다(전환 중 회색을 읽어 로컬에서 가끔 실패했다).
    const context=await browser.newContext({viewport:{width:390,height:844},colorScheme:theme,reducedMotion:'reduce'});
    const page=await context.newPage();
    await page.goto('/index.html');
    const card=page.locator('.lecture-card').first();
    await card.locator('[data-library-toggle=bookmarks]').click();
    await card.locator('[data-library-toggle=read]').click();
    const colors=await page.evaluate(()=>{
      const css=selector=>getComputedStyle(document.querySelector(selector));
      const quote=css('.today-line');
      return {
        primary:css('.today-source').color,
        quoteInk:css('.today-key').color,quoteMuted:css('.today-random').color,
        quoteSurface:quote.backgroundColor,
        saved:css('.lecture-card [data-library-toggle=bookmarks]').color,
        savedSurface:css('.lecture-card [data-library-toggle=bookmarks]').backgroundColor,
        mark:css('.lecture-card .read-mark').color,markSurface:css('.lecture-card .read-mark').backgroundColor,
        selected:css('.filter-chips button[aria-pressed=true]').color,selectedSurface:getComputedStyle(document.querySelector('.filter-chips button[aria-pressed=true]'),'::before').backgroundColor
      };
    });
    expect(colors.saved).toBe(colors.primary);
    for(const [ink,surface] of [['quoteInk','quoteSurface'],['quoteMuted','quoteSurface'],
      ['primary','quoteSurface'],['saved','savedSurface'],['mark','markSurface'],['selected','selectedSurface']]){
      expect(contrast(colors[ink],colors[surface]),`${theme}: ${ink}/${surface}`).toBeGreaterThanOrEqual(4.5);
    }
    await page.locator('#search').focus();
    await expect(page.locator('#search')).toHaveCSS('outline-color',colors.primary);
    await page.goto('/lectures/affirmation-20261101.html');
    const detail=await page.evaluate(()=>{
      const button=getComputedStyle(document.querySelector('#copy'));
      return {progress:getComputedStyle(document.querySelector('.read-progress'),'::before').backgroundColor,
        button:button.backgroundColor,buttonInk:button.color};
    });
    expect(detail.progress).toBe(colors.primary);
    expect(detail.button).toBe(colors.primary);
    expect(contrast(detail.buttonInk,detail.button)).toBeGreaterThanOrEqual(4.5);
    await context.close();
  }
});
