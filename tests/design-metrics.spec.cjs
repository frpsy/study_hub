// 디자인 개편 v16 측정 기준선 (docs/design-overhaul-plan-2026-11-26.md 6절).
// - 목표값(TARGETS)은 단계가 끝날 때 enforce를 true로 바꿔 강제한다. 그 전에는 값만 기록한다.
// - 가로 넘침·레이아웃 이동처럼 지금도 지켜지는 계약은 처음부터 검사한다.
// - 측정 결과는 콘솔의 DESIGN_METRICS 줄과 test-results/design-metrics/*.json에 남는다.
const {test,expect}=require('@playwright/test');
const fs=require('node:fs');
const zlib=require('node:zlib');
const path=require('node:path');

const ROOT=path.resolve(__dirname,'..');
const lectures=require('../lectures.json');
const FIXTURES=['two-stages-meditation','MdDj5RZkMB4']; // 대표 이미지 있는 강의, 상세 요약이 가장 긴 강의
const PAGES=[{name:'home',url:'/index.html'},...FIXTURES.map(id=>({name:id,url:`/lectures/${id}.html`}))];
const FOLD={width:390,height:844};

const TARGETS={
  homeDestinationsAboveFold:{min:6,enforce:true,stage:'S3'},
  homeTodayLineAboveFold:{enforce:true,stage:'S0.5'},           // 지금도 지켜진다
  lectureFirstPointAboveFold:{enforce:true,stage:'S4'},
  // 용량 예산. 원본 글자 수가 아니라 전송 크기(gzip)와 강의 1편당 값으로 잰다. 강의가 늘거나 코드를 읽기 좋게 써도 터지지 않는다.
  gzipBytes:{'assets/site.js':12*1024,'assets/lecture-interactive.js':8*1024,'assets/site.css':34*1024},
  shellBytes:370*1024,                                          // 강의 수와 무관한 사전 캐시 파일(제목 글꼴 약 160KB 포함)
  perLecture:{catalog:24*1024,searchIndex:2*1024,pageAverage:44*1024},
  // 홈은 S3에서 오늘의 한 문장 타일 높이를 미리 잡아 0.0385 → 0.0011이 됐다.
  layoutShift:{max:0.01,homeMax:0.01,stage:'S3'}
};
function record(name,data){
  const dir=path.join(ROOT,'test-results','design-metrics');
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,name+'.json'),JSON.stringify(data,null,2));
  console.log('DESIGN_METRICS '+name+' '+JSON.stringify(data));
}
async function freshPage(browser,{viewport=FOLD,theme='light',size='md'}={}){
  const context=await browser.newContext({viewport,reducedMotion:'reduce',colorScheme:theme});
  await context.addInitScript(([theme,size])=>{
    try{localStorage.setItem('study-site-appearance',theme);localStorage.setItem('study-site-text-size',size);}catch{}
  },[theme,size]);
  return {context,page:await context.newPage()};
}
const overflow=page=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);

test('first screen at 390x844: home destinations and lecture first point',async({browser})=>{
  const {context,page}=await freshPage(browser);
  await page.goto('/index.html');
  await expect(page.locator('#lecture-list .lecture').first()).toBeVisible();
  const home=await page.evaluate(()=>{
    const inFold=el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&r.top>=0&&r.bottom<=innerHeight;};
    const links=[...document.querySelectorAll('main a[href]')]
      .filter(a=>!a.getAttribute('href').startsWith('#')&&inFold(a));
    const today=document.querySelector('.today-line, [data-today-line]');
    return {
      destinationsAboveFold:new Set(links.map(a=>a.href)).size,
      topicFiltersAboveFold:[...document.querySelectorAll('main [data-filter-for]')].filter(inFold).length,
      todayLineBottom:today?Math.round(today.getBoundingClientRect().bottom):null,
      firstCardTitleBottom:Math.round(document.querySelector('#lecture-list .lecture h2').getBoundingClientRect().bottom)
    };
  });
  const lecture={};
  for(const id of FIXTURES){
    await page.goto(`/lectures/${id}.html`);
    lecture[id]=await page.evaluate(()=>{
      const first=document.querySelector('#lecture-overview li, #lecture-overview p');
      const hero=document.querySelector('.lecture-hero');
      return {
        firstPointBottom:first?Math.round(first.getBoundingClientRect().bottom):null,
        heroHeight:hero?Math.round(hero.getBoundingClientRect().height):0
      };
    });
  }
  record('first-screen',{viewport:FOLD,home,lecture,targets:TARGETS});
  if(TARGETS.homeTodayLineAboveFold.enforce)expect(home.todayLineBottom).toBeLessThanOrEqual(FOLD.height);
  if(TARGETS.homeDestinationsAboveFold.enforce)expect(home.destinationsAboveFold).toBeGreaterThanOrEqual(TARGETS.homeDestinationsAboveFold.min);
  if(TARGETS.lectureFirstPointAboveFold.enforce)for(const id of FIXTURES)expect(lecture[id].firstPointBottom,id).toBeLessThanOrEqual(FOLD.height);
  await context.close();
});

// 홈의 오늘의 한 문장은 날짜에 따라 바뀐다. 기본 검사는 1월 1일(첫 강의, 서버가 그린 문장 그대로)로 고정해
// 매일 같은 결과를 내고, 다른 문장으로 바뀌는 날은 한 줄 차이까지만 허용하는 검사를 따로 둔다.
const SWAP_SHIFT_MAX=0.035;
for(const {name,url,swap} of [...PAGES,{name:'home-daily-swap',url:'/index.html',swap:true}]){
  test(`layout shift stays near zero after load: ${name}`,async({browser,browserName})=>{
    test.skip(browserName!=='chromium','layout-shift 항목은 Chromium만 지원한다');
    test.setTimeout(60000);
    const {context,page}=await freshPage(browser);
    // CPU 4배 감속: 첫 그림이 스크립트보다 먼저 나오는 느린 기기를 흉내 내 결과를 매번 같게 만든다.
    const cdp=await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
    await page.addInitScript(()=>{
      window.__cls=0;window.__moved=[];
      new PerformanceObserver(list=>{for(const e of list.getEntries())if(!e.hadRecentInput){window.__cls+=e.value;
        for(const s of e.sources)window.__moved.push(`${s.node?.className||s.node?.nodeName} y${Math.round(s.previousRect.y)} h${Math.round(s.previousRect.height)} → y${Math.round(s.currentRect.y)} h${Math.round(s.currentRect.height)}`);}})
        .observe({type:'layout-shift',buffered:true});
    });
    if(!swap)await page.clock.setFixedTime(new Date(2026,0,1,12));
    await page.goto(url,{waitUntil:'load'});
    await page.waitForTimeout(3000);
    const value=Number((await page.evaluate(()=>window.__cls)).toFixed(4));
    record(`layout-shift-${name}`,{cls:value,moved:await page.evaluate(()=>window.__moved.slice(0,8)),today:await page.evaluate(()=>document.querySelector('.today-key')?.textContent??null)});
    expect(value,name).toBeLessThan(swap?SWAP_SHIFT_MAX:TARGETS.layoutShift[name==='home'?'homeMax':'max']);
    await context.close();
  });
}

test('asset and precache size budget',async()=>{
  const size=p=>fs.statSync(path.join(ROOT,p)).size;
  const sum=list=>list.reduce((total,p)=>total+size(p),0);
  const shell=['offline.html','manifest.webmanifest','assets/icon.svg','assets/icon-512.png','assets/apple-touch-icon.png',
    'assets/site.css','assets/site.js','assets/theme.js','assets/search.js','assets/lecture-interactive.js','assets/fonts/gowun-batang-bold.woff2'];
  const data={
    gzip:Object.fromEntries(Object.keys(TARGETS.gzipBytes).map(p=>[p,zlib.gzipSync(fs.readFileSync(path.join(ROOT,p)),{level:9}).length])),
    shellBytes:sum(shell),
    perLecture:{
      catalog:Math.round(sum(['index.html','lectures.json','search-index.json'])/lectures.length),
      searchIndex:Math.round(size('search-index.json')/lectures.length),
      pageAverage:Math.round(sum(lectures.map(l=>`lectures/${l.id}.html`))/lectures.length)
    }
  };
  record('size',data);
  for(const [p,max] of Object.entries(TARGETS.gzipBytes))expect(data.gzip[p],p).toBeLessThanOrEqual(max);
  expect(data.shellBytes).toBeLessThanOrEqual(TARGETS.shellBytes);
  for(const [name,max] of Object.entries(TARGETS.perLecture))expect(data.perLecture[name],name).toBeLessThanOrEqual(max);
});

// 분기점(360·390·768·780·1024px) 앞뒤 1px과 대표 폭, 가로 모드, 200% 확대 상당(640px).
const WIDTHS=[359,360,361,389,390,391,767,768,769,779,780,781,1023,1024,1025,1280];
for(const {name,url} of PAGES){
  test(`no horizontal overflow across widths: ${name}`,async({browser})=>{
    const {context,page}=await freshPage(browser);
    await page.goto(url);
    const result={};
    for(const width of WIDTHS){
      await page.setViewportSize({width,height:844});
      result[width]=await overflow(page);
    }
    await page.setViewportSize({width:844,height:390}); result['844x390']=await overflow(page);
    await page.setViewportSize({width:640,height:450}); result['zoom200']=await overflow(page);
    record(`overflow-${name}`,result);
    for(const [key,value] of Object.entries(result))expect(value,`${name} @ ${key}`).toBeLessThanOrEqual(1);
    await context.close();
  });

  test(`no horizontal overflow across text sizes and themes: ${name}`,async({browser})=>{
    test.setTimeout(90000);
    const result={};
    for(const width of [360,1280])for(const theme of ['light','dark'])for(const size of ['sm','md','lg']){
      const {context,page}=await freshPage(browser,{viewport:{width,height:844},theme,size});
      await page.goto(url);
      result[`${width}-${theme}-${size}`]=await overflow(page);
      await context.close();
    }
    record(`overflow-settings-${name}`,result);
    for(const [key,value] of Object.entries(result))expect(value,`${name} @ ${key}`).toBeLessThanOrEqual(1);
  });
}
