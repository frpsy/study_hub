// 도식·타임라인 상호작용. 특정 강의 id를 박지 않고 데이터에서 상호작용을 쓰는 강의를 고른다.
const {test,expect}=require('@playwright/test');
const records=require('../data/lecture_compact.json');
const lectures=require('../lectures.json');
const interactive=lectures.map(row=>({id:row.id,record:records[row.id]}))
  .filter(({record})=>record.explore||record.detail.some(s=>s.slider||s.cells||s.figure?.mode));
const url=id=>`/lectures/${id}.html`;
const overflow=page=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);

test('at least one lecture uses the interactive parts',()=>{expect(interactive.length).toBeGreaterThan(0);});

for(const {id,record} of interactive){
  test(`without scripts every diagram item, stage and timeline line is readable: ${id}`,async({browser})=>{
    const context=await browser.newContext({javaScriptEnabled:false,viewport:{width:375,height:812}});
    const page=await context.newPage();await page.goto(url(id));
    for(const item of await page.locator('.figure-items>li,.slider-stages>li,.cells-states>li').all())await expect(item).toBeVisible();
    await expect(page.locator('.ix-choices,.ix-range,.ix-check,.ix-art,.ix-cells,.ix-weeks')).toHaveCount(0);
    await expect(page.locator('[data-timeline-explorer]')).toBeHidden();
    expect(await overflow(page)).toBeLessThanOrEqual(1);
    await context.close();
  });

  test(`diagrams switch, check and slide by keyboard without storing anything: ${id}`,async({page})=>{
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    await page.setViewportSize({width:375,height:812});
    await page.goto(url(id));
    // 읽던 위치(study-hub-resume)는 기존 '이어 읽기'가 저장한다. 그 밖에는 늘지 않아야 한다.
    const stored=()=>page.evaluate(()=>JSON.stringify(Object.keys(localStorage).filter(key=>key!=='study-hub-resume').sort()));
    const before=await stored();
    const detail=await page.locator('.detail-body>p').allTextContents();

    for(const figure of await page.locator('.lecture-figure[data-mode="switch"]').all()){
      const items=figure.locator('.figure-items>li');const total=await items.count();
      const choices=figure.locator('.ix-choice');
      await expect(choices).toHaveCount(total+1);
      await choices.nth(1).focus();await page.keyboard.press('Enter');
      await expect(choices.nth(1)).toHaveAttribute('aria-pressed','true');
      await expect(items.filter({visible:true})).toHaveCount(1);
      await choices.first().click();
      await expect(items.filter({visible:true})).toHaveCount(total);
    }
    for(const figure of await page.locator('.lecture-figure[data-mode="check"]').all()){
      const boxes=figure.locator('input[type="checkbox"]');
      await boxes.first().focus();await page.keyboard.press('Space');
      await expect(figure.locator('.ix-status')).toContainText(`${await boxes.count()}개 중 1개`);
      // 제목과 설명은 체크 상자 옆 한 칸에 세로로 쌓인다(좁게 갈라지지 않는다).
      for(const label of await figure.locator('.ix-check').all()){
        const body=await label.locator('.ix-check-body').boundingBox();const whole=await label.boundingBox();
        expect(body.width).toBeGreaterThanOrEqual(whole.width-34);
      }
    }
    for(const slider of await page.locator('.lecture-slider').all()){
      const range=slider.locator('input[type="range"]');
      await expect(slider.locator('.slider-stages>li').filter({visible:true})).toHaveCount(1);
      await expect(range).toHaveAccessibleName(await slider.locator('.slider-title').textContent());
      await range.focus();await page.keyboard.press('End');
      await expect(slider.locator('.slider-stages>li').filter({visible:true})).toHaveText(await slider.locator('.slider-stages>li').last().textContent());
    }
    // 상세 요약 본문은 어떤 조작에도 그대로다.
    expect(await page.locator('.detail-body>p').allTextContents()).toEqual(detail);
    for(const paragraph of await page.locator('.detail-body>p').all())await expect(paragraph).toBeVisible();
    expect(await stored()).toBe(before);
    expect(await overflow(page)).toBeLessThanOrEqual(1);
    for(const control of await page.locator('.ix-choice,.ix-check,.ix-range,.ix-search,a.ix-row').filter({visible:true}).all())
      expect((await control.boundingBox()).height).toBeGreaterThanOrEqual(43.5);
    expect(errors).toEqual([]);
  });

  test(`pictures follow the choices and move only when motion is welcome: ${id}`,async({page})=>{
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    await page.setViewportSize({width:375,height:812});
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.goto(url(id));
    // 스크롤을 따라가는 읽기 진행 막대(기존 기능)는 빼고, 시간으로 도는 움직임만 센다.
    const running=()=>page.evaluate(()=>document.getAnimations().filter(a=>a.playState==='running'&&a.timeline===document.timeline).length);
    for(const figure of await page.locator('.lecture-figure.has-art').all()){
      await figure.scrollIntoViewIfNeeded();await expect(figure).toHaveClass(/is-live/);
      await expect(figure.locator('.ix-art')).toHaveAttribute('aria-hidden','true');
      // 그림의 원을 누르면 같은 단추를 누른 것과 같다.
      await figure.locator('.art-node').nth(1).click();
      await expect(figure.locator('.ix-choice').nth(2)).toHaveAttribute('aria-pressed','true');
      await expect(figure.locator('.figure-items>li').filter({visible:true})).toHaveCount(1);
      expect(await figure.locator('.art-flow.is-on').first().evaluate(node=>getComputedStyle(node).animationName)).toBe('ix-dash');
    }
    for(const cells of await page.locator('.lecture-cells').all()){
      await cells.scrollIntoViewIfNeeded();
      await expect(cells.locator('.ix-cells>i')).toHaveCount(48);
      await expect(cells.locator('.is-gone')).toHaveCount(7);
      await cells.locator('.ix-choice').nth(1).click();
      await expect(cells.locator('.is-odd')).toHaveCount(7);
      await expect(cells.locator('.cells-states>li').filter({visible:true})).toHaveCount(1);
    }
    for(const figure of await page.locator('.lecture-figure[data-mode="check"]').all()){
      for(const box of await figure.locator('input[type="checkbox"]').all())await box.check();
      await expect(figure.locator('.ix-status')).toContainText('모두 표시했습니다');
    }
    expect(await overflow(page)).toBeLessThanOrEqual(1);
    // 움직임 줄이기에서는 아무것도 움직이지 않는다.
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.reload();
    for(const figure of await page.locator('.lecture-figure,.lecture-slider').all()){await figure.scrollIntoViewIfNeeded();}
    await expect.poll(running).toBe(0);
    expect(errors).toEqual([]);
  });

  test(`timeline explorer searches and filters the pasted timeline: ${id}`,async({page})=>{
    test.skip(!record.explore);
    await page.goto(url(id));
    const explorer=page.locator('[data-timeline-explorer]');
    const rows=explorer.locator('.ix-timeline>li');
    const total=await rows.count();expect(total).toBeGreaterThan(5);
    const first=await rows.first().locator('span').last().textContent();
    await explorer.locator('.ix-search').fill(first);
    await expect(rows.filter({visible:true}).first()).toContainText(first);
    await explorer.locator('.ix-search').fill('없는낱말없는낱말');
    await expect(explorer.locator('.ix-status')).toHaveText('맞는 항목이 없습니다.');
    await explorer.locator('.ix-search').fill('');
    await explorer.locator('.ix-choice').nth(1).click();
    const filtered=await rows.filter({visible:true}).count();
    expect(filtered).toBeGreaterThan(0);expect(filtered).toBeLessThan(total);
    await expect(rows.first().locator('a')).toHaveAttribute('href',/watch\?v=.+&t=\d+s$/);
    // 원문과 복사 대상은 그대로다.
    expect(await page.locator('#comment code').textContent()).toBe(record.timeline);
  });
}
