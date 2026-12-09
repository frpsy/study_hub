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
