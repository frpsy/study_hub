const {test,expect}=require('@playwright/test');
for(const [width,id] of [[320,'hw4_kLaHOMg'],[390,'2VTv6WW8Kn8'],[430,'ENm40KZM1_g'],[1280,'hw4_kLaHOMg']]){
  test('핵심을 떠올리고 본문으로 돌아간다 '+width,async({page})=>{
    await page.setViewportSize({width,height:800});
    await page.goto('/lectures/'+id+'.html');
    const answers=await page.locator('#lecture-overview .summary-list > li').evaluateAll(items=>items.map(item=>{
      const copy=item.cloneNode(true);
      copy.querySelector('.point-label')?.remove();
      return copy.textContent.trim();
    }));
    await page.locator('.recall-jump').click();
    const panel=page.locator('#lecture-recall');
    await expect(panel).toBeInViewport();
    await expect(panel.locator('details[open]')).toHaveCount(0);
    await expect(panel.locator('details p')).toHaveText(answers);
    await panel.locator('summary').first().press('Enter');
    await expect(panel.locator('details p').first()).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await panel.locator('a').click();
    await expect(page).toHaveURL(/#lecture-detail$/);
  });
}
test('같은 상황의 두 관점을 선택하고 나란히 비교한다',async({page})=>{
  await page.goto('/lectures/affirmation-20261101.html');
  const box=page.locator('.case-branches');
  for(const width of [320,1280]){
    await page.setViewportSize({width,height:800});
    await box.locator('summary').first().press('Enter');
    await box.locator('summary').last().press('Enter');
    for(const p of await box.locator('p').all())await expect(p).toBeVisible();
    expect(await box.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    await page.reload();
  }
});
