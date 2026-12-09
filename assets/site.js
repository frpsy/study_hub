/* Shared navigation, search, text copying and deployed-version feedback. */
(()=>{
  const header=document.querySelector('.site-header');
  const readingNav=document.querySelector('.reading-nav');
  let headerHidden=false;
  function syncNavigationSize(){
    const headerHeight=header ? header.getBoundingClientRect().height : 0;
    document.documentElement.style.setProperty('--header-height',headerHeight+'px');
    // 강의 페이지는 헤더 아래에 목차가 붙어 있다. 앵커로 이동하면 섹션의 위 선이 목차 아래 선과 겹치게 둔다.
    const navHeight=readingNav ? readingNav.getBoundingClientRect().height : 0;
    const shownHeader=headerHidden ? 0 : headerHeight;
    const offset=readingNav ? shownHeader+navHeight-1 : shownHeader+16;
    document.documentElement.style.setProperty('--anchor-offset',offset+'px');
  }
  syncNavigationSize();
  window.addEventListener('resize',syncNavigationSize);
  if('ResizeObserver' in window){
    const sizes=new ResizeObserver(syncNavigationSize);
    if(header)sizes.observe(header);
    if(readingNav)sizes.observe(readingNav);
  }
  // 내려 읽으면 헤더를 숨기고 올리면 보인다. 맨 위 근처와 헤더 안 초점 이동 중에는 늘 보인다.
  if(header){
    const root=document.documentElement;
    let lastY=window.scrollY,ticking=false,lockUntil=0;
    const setHidden=hidden=>{if(headerHidden!==hidden){headerHidden=hidden;root.classList.toggle('header-hidden',hidden);syncNavigationSize()}};
    function updateHeaderVisibility(){
      ticking=false;
      const y=Math.max(0,window.scrollY);
      if(performance.now()<lockUntil){lastY=y;return}
      const delta=y-lastY;
      const limit=header.getBoundingClientRect().height+60;
      if(y<=limit||delta<-6)setHidden(false);
      else if(delta>6&&!header.contains(document.activeElement))setHidden(true);
      if(Math.abs(delta)>6||y<=limit)lastY=y;
    }
    window.addEventListener('scroll',()=>{if(!ticking){ticking=true;requestAnimationFrame(updateHeaderVisibility)}},{passive:true});
    header.addEventListener('focusin',()=>setHidden(false));
    // 페이지 안 링크는 도착 방향에 맞춰 헤더 상태를 먼저 정해 도착 위치를 목차에 맞춘다.
    document.addEventListener('click',event=>{
      const link=event.target.closest&&event.target.closest('a[href^="#"]');
      if(!link||link.getAttribute('href').length<2)return;
      let id;try{id=decodeURIComponent(link.getAttribute('href').slice(1))}catch{return}
      const target=document.getElementById(id);
      if(!target)return;
      const top=target.getBoundingClientRect().top;
      const arrivalY=window.scrollY+top;
      lockUntil=performance.now()+900;
      setHidden(top>0&&arrivalY>header.getBoundingClientRect().height+60);
    },true);
  }
  function revealAnchor(){
    let id;try{id=decodeURIComponent(location.hash.slice(1))}catch{return}if(!id)return;
    const target=document.getElementById(id);if(!target)return;
    for(let parent=target;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true;
    if(target.tagName==='SUMMARY')target.parentElement.open=true;
    target.scrollIntoView({block:'start'});
  }
  window.addEventListener('hashchange',revealAnchor);
  if(location.hash)revealAnchor();
  const libraryKeys={bookmarks:'study-hub-bookmarks',read:'study-hub-read'};
  const library={bookmarks:new Set(),read:new Set()};
  const libraryButtons=[...document.querySelectorAll('[data-library-toggle]')];
  const refreshLibraryButtons=()=>{
    libraryButtons.forEach(button=>{
      const lecture=button.closest('[data-video-id]');
      const kind=button.dataset.libraryToggle;
      const selected=library[kind].has(lecture.dataset.videoId);
      button.setAttribute('aria-pressed',String(selected));
      if(kind==='bookmarks'){
        button.title=selected?'저장 취소':'나중에 읽을 강의 저장';
        button.setAttribute('aria-label',selected?'북마크 저장됨':'북마크 저장');
        const label=button.querySelector('[data-bookmark-label]');
        if(label)label.textContent=selected?'저장됨':'저장';
      }
      else{
        lecture.classList.toggle('is-read',selected);
        const label=button.querySelector('[data-read-label]');
        if(label)label.textContent=button.closest('.lecture-card')?'읽음':(selected?'읽음 완료':'읽음 표시');
      }
    });
  };
  const restoreLibrary=()=>{
    for(const [kind,key] of Object.entries(libraryKeys)){
      try{
        const values=JSON.parse(localStorage.getItem(key));
        library[kind]=new Set(Array.isArray(values)?values.filter(value=>typeof value==='string'):[]);
      }catch{}
    }
    refreshLibraryButtons();
  };
  restoreLibrary();
  libraryButtons.forEach(button=>{
    button.hidden=false;
    button.addEventListener('click',()=>{
      const id=button.closest('[data-video-id]').dataset.videoId;
      const kind=button.dataset.libraryToggle,ids=library[kind];
      if(ids.has(id))ids.delete(id);else ids.add(id);
      try{localStorage.setItem(libraryKeys[kind],JSON.stringify([...ids]))}catch{}
      refreshLibraryButtons();
      document.dispatchEvent(new Event('library-change'));
      if(button.closest('[hidden]'))document.querySelector('[data-bookmark-filter]')?.focus();
    });
  });
  window.addEventListener('pageshow',restoreLibrary);
  window.addEventListener('storage',event=>{
    if(event.key===null||Object.values(libraryKeys).includes(event.key)){
      restoreLibrary();
      document.dispatchEvent(new Event('library-change'));
    }
  });
  document.querySelectorAll('[data-filter-input]').forEach(input=>{
    const target=document.querySelector(input.dataset.filterInput);if(!target)return;
    const normalize=value=>value.normalize('NFKC').toLocaleLowerCase();
    const compactHangul=value=>value.replace(/([가-힣])\s+(?=[가-힣])/g,'$1');
    const searchIndex=[...target.querySelectorAll('[data-search]')].map(card=>{
      const sections=[...card.querySelectorAll('.search-section-link')].map(link=>({
        link,heading:normalize(link.querySelector('span').textContent),
        source:link.dataset.searchDetail||link.querySelector('span').textContent,
        text:normalize(link.dataset.searchDetail||link.querySelector('span').textContent)
      }));
      const lead=card.querySelector('.card-lead')?.textContent||'';
      const text=normalize([card.dataset.search,lead,...sections.map(section=>section.text)].join(' / '));
      return {card,text,compactText:compactHangul(text),sections};
    });
    const count=document.getElementById(input.dataset.count),empty=document.getElementById(input.dataset.empty);
    const topicLabel=target.querySelector('#catalog-topic');
    const clearButton=document.querySelector('[data-clear-for="'+input.id+'"]');
    const chips=[...target.querySelectorAll('[data-filter-for="topic"]')];
    const bookmarkFilter=target.querySelector('[data-bookmark-filter]');
    const persist=input.dataset.persistQuery==='true';
    const emptySearch=empty?.querySelector('[data-clear-search]');
    const emptyTopic=empty?.querySelector('[data-clear-topic]');
    const emptyMessage=empty?.querySelector('[data-empty-message]');
    const emptyBookmarks=empty?.querySelector('[data-clear-bookmarks]');
    const searchEmptyMessage=emptyMessage?.textContent;
    let topic='',bookmarkedOnly=false;
    const filter=(saveURL=false)=>{
      const words=normalize(input.value.trim()).split(/\s+/).filter(Boolean);let shown=0;
      const matches=(text,compactText)=>words.every(word=>text.includes(word)||(/[가-힣]/.test(word)&&compactText.includes(word)));
      const feature=target.querySelector('.bento');
      if(feature)feature.hidden=words.length>0;
      searchIndex.forEach(({card,text,compactText,sections})=>{
        const matchesTopic=!topic||card.dataset.topic===topic;
        const matchesBookmark=!bookmarkedOnly||library.bookmarks.has(card.dataset.videoId);
        card.hidden=!matchesTopic||!matchesBookmark||!matches(text,compactText);
        if(!card.hidden)shown++;
        const match=!card.hidden&&words.length
          ? sections.find(section=>matches(section.heading,compactHangul(section.heading)))
            ||sections.filter(section=>matches(section.text,compactHangul(section.text)))
              .sort((a,b)=>words.reduce((score,word)=>score+b.text.split(word).length-a.text.split(word).length,0))[0]
          : undefined;
        sections.forEach(section=>{section.link.hidden=section!==match});
        const context=card.querySelector('.search-context');
        if(context){
          context.hidden=card.hidden||!words.length;
          context.replaceChildren();
          if(!context.hidden){
            const source=match?match.source:card.dataset.search||text;
            const lower=source.toLocaleLowerCase();
            const indices=words.map(word=>lower.indexOf(word)).filter(index=>index>=0);
            const start=Math.max(0,(indices.length?Math.min(...indices):0)-30);
            const excerpt=(start?'…':'')+source.slice(start,start+120)+(source.length>start+120?'…':'');
            context.append(document.createTextNode('검색된 문맥 · '));
            // Construct text nodes only: search terms and source text are never HTML.
            let rest=excerpt;
            while(rest){
              const found=words.map(word=>({word,index:rest.toLocaleLowerCase().indexOf(word)}))
                .filter(hit=>hit.index>=0).sort((a,b)=>a.index-b.index||b.word.length-a.word.length)[0];
              if(!found){context.append(document.createTextNode(rest));break}
              context.append(document.createTextNode(rest.slice(0,found.index)));
              const mark=document.createElement('mark');
              mark.textContent=rest.slice(found.index,found.index+found.word.length);context.append(mark);
              rest=rest.slice(found.index+found.word.length);
            }
          }
        }
      });
      if(topicLabel)topicLabel.textContent=[topic,bookmarkedOnly?'북마크':''].filter(Boolean).join(' · ')||'전체';
      bookmarkFilter?.setAttribute('aria-pressed',String(bookmarkedOnly));
      if(count)count.textContent=shown+'개 '+input.dataset.noun;
      if(empty)empty.hidden=shown!==0;
      if(emptyMessage){
        emptyMessage.textContent=bookmarkedOnly
          ? (library.bookmarks.size?'조건에 맞는 북마크가 없습니다.':'북마크한 강의가 없습니다.')
          : searchEmptyMessage;
      }
      if(emptyBookmarks)emptyBookmarks.hidden=!bookmarkedOnly;
      if(clearButton)clearButton.hidden=!input.value;
      if(emptySearch)emptySearch.hidden=!words.length;
      if(emptyTopic)emptyTopic.hidden=!topic;
      if(saveURL && persist){
        const url=new URL(location.href);
        if(input.value.trim())url.searchParams.set('q',input.value);else url.searchParams.delete('q');
        if(topic)url.searchParams.set('topic',topic);else url.searchParams.delete('topic');
        if(bookmarkedOnly)url.searchParams.set('bookmarks','1');else url.searchParams.delete('bookmarks');
        // Replacing this entry preserves the search when returning from a reading
        // page, without adding a browser-history entry for every keystroke.
        try{history.replaceState(history.state,'',url.href)}catch{}
      }
      chips.forEach(button=>button.setAttribute('aria-pressed',String((button.dataset.value||'')===topic)));
    };
    const fromURL=()=>{
      const params=new URLSearchParams(location.search);
      input.value=params.get('q')||'';
      const wanted=params.get('topic')||'';
      bookmarkedOnly=params.get('bookmarks')==='1'||wanted==='bookmarks';
      topic=chips.some(button=>button.dataset.value===wanted)?wanted:'';
    };
    fromURL();
    if(bookmarkFilter){
      bookmarkFilter.hidden=false;
      bookmarkFilter.addEventListener('click',()=>{bookmarkedOnly=!bookmarkedOnly;filter(true)});
    }
    document.addEventListener('library-change',()=>filter());
    input.addEventListener('input',()=>filter(true));filter();
    if(persist){
      const restore=()=>{fromURL();filter()};
      window.addEventListener('pageshow',restore);
      window.addEventListener('popstate',restore);
    }
    const clearSearch=()=>{input.value='';filter(true);input.focus()};
    clearButton?.addEventListener('click',clearSearch);
    emptySearch?.addEventListener('click',clearSearch);
    emptyTopic?.addEventListener('click',()=>{topic='';filter(true);chips.find(button=>!button.dataset.value)?.focus()});
    emptyBookmarks?.addEventListener('click',()=>{bookmarkedOnly=false;filter(true);bookmarkFilter?.focus()});
    chips.forEach(button=>button.addEventListener('click',()=>{
      const value=button.dataset.value||'';
      topic=topic===value?'':value;
      filter(true);
    }));
  });
  // 오늘의 한 문장: 날짜마다 다른 강의의 한 문장을 보여 준다. 스크립트가 없으면 최신 강의가 그대로 보인다.
  const today=document.querySelector('.today-line');
  if(today){
    const pool=[...document.querySelectorAll('#lecture-list .lecture-card')].filter(card=>card.querySelector('.card-lead'));
    if(pool.length){
      const now=new Date();
      const day=Math.floor((Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())-Date.UTC(2026,0,1))/864e5);
      const quote=today.querySelector('.today-key'),source=today.querySelector('.today-source');
      const random=today.querySelector('.today-random');
      const render=card=>{
        const title=card.querySelector('.card-link');
        quote.textContent=card.querySelector('.card-lead').textContent;
        source.setAttribute('href',title.getAttribute('href'));
        source.textContent=title.textContent+' · '+card.dataset.creator;
      };
      render(pool[((day%pool.length)+pool.length)%pool.length]);
      const alternatives=()=>pool.filter(card=>card.querySelector('.card-lead').textContent!==quote.textContent);
      random.hidden=!alternatives().length;
      random.addEventListener('click',()=>{
        const choices=alternatives();
        if(!choices.length)return;
        quote.classList.remove('is-changing');
        render(choices[Math.floor(Math.random()*choices.length)]);
        if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
          void quote.offsetWidth;
          quote.classList.add('is-changing');
        }
      });
    }
  }
  document.querySelectorAll('.catalog-sort').forEach(select=>{
    const list=document.getElementById('lecture-list');if(!list)return;
    const cards=[...list.children].filter(el=>el.matches('[data-video-id],[data-kind]'));
    const original=new Map(cards.map((card,index)=>[card,index]));
    const modes=new Set([...select.options].map(option=>option.value));
    const stamp=(card,key)=>{const value=Date.parse(card.dataset[key]||'');return Number.isNaN(value)?-Infinity:value};
    const views=card=>{const raw=card.dataset.views;const value=raw===undefined||raw===''?NaN:Number(raw);return Number.isNaN(value)?-Infinity:value};
    const note=document.getElementById('views-note');
    const apply=(mode,save)=>{
      if(!modes.has(mode))mode='latest';
      const key=mode==='added'?'added':'date';
      const value=mode==='views'?views:card=>stamp(card,key);
      // 같은 값이면 등록 순서(최신순)를 유지하고, 값이 없는 자료는 맨 뒤로 보낸다.
      [...cards].sort((a,b)=>value(b)-value(a)||original.get(a)-original.get(b)).forEach(card=>list.appendChild(card));
      list.dataset.sortMode=mode;
      if(note)note.hidden=mode!=='views';
      select.value=mode;
      if(save){
        try{localStorage.setItem('study-hub-sort',mode)}catch{}
        const url=new URL(location.href);
        if(mode==='latest')url.searchParams.delete('sort');else url.searchParams.set('sort',mode);
        try{history.replaceState(history.state,'',url.href)}catch{}
      }
    };
    const saved=()=>{let mode=new URLSearchParams(location.search).get('sort');if(!mode){try{mode=localStorage.getItem('study-hub-sort')}catch{}}return mode||'latest'};
    select.hidden=false;
    select.addEventListener('change',()=>apply(select.value,true));
    apply(saved(),false);
    window.addEventListener('pageshow',()=>apply(saved(),false));
  });
  document.querySelectorAll('[data-copy-target]').forEach(button=>{
    const originalLabel=button.textContent.trim();
    let resetTimer;
    button.addEventListener('click',async()=>{
      const source=document.getElementById(button.dataset.copyTarget);
      const status=button.parentElement.querySelector('[role="status"]')||document.getElementById('status');
      if(!source)return;
      clearTimeout(resetTimer);
      try{
        if(!navigator.clipboard?.writeText)throw new Error('Clipboard API unavailable');
        await navigator.clipboard.writeText(source.textContent);
        button.textContent='복사 완료 ✓';
        if(status)status.textContent='복사됨';
      }catch{
        const disclosure=source.closest?.('details');
        if(disclosure)disclosure.open=true;
        const selection=window.getSelection(),range=document.createRange();
        range.selectNodeContents(source);selection.removeAllRanges();selection.addRange(range);
        button.textContent='텍스트 선택됨';
        if(status)status.textContent='선택한 내용을 직접 복사해 주세요.';
      }
      resetTimer=setTimeout(()=>{button.textContent=originalLabel;if(status)status.textContent=''},2200);
    });
  });

  // The label identifies the JavaScript actually loaded by this tab. A fresh,
  // uncached version manifest allows comparison with the currently deployed site.
  const siteScriptURL=document.currentScript?.src;
  const CLIENT_VERSION=siteScriptURL ? new URL(siteScriptURL).searchParams.get('v') || 'unknown' : 'unknown';
  const footer=document.querySelector('.site-footer-inner');
  if(footer && siteScriptURL){
    const versionBox=document.createElement('span');
    versionBox.className='site-version';
    versionBox.setAttribute('role','status');
    versionBox.textContent='화면 v'+CLIENT_VERSION+' · 최신 버전 확인 중';
    footer.append(versionBox);
    const manifestURL=new URL('../build-info.json',siteScriptURL);
    manifestURL.searchParams.set('check',String(Date.now()));
    fetch(manifestURL.href,{cache:'no-store'})
      .then(response=>{if(!response.ok)throw new Error('Version check unavailable');return response.json()})
      .then(info=>{
        if(typeof info.version!=='string')throw new Error('Invalid version');
        if(info.version===CLIENT_VERSION){
          versionBox.textContent='화면 v'+CLIENT_VERSION+' · 최신 버전';
        }else{
          versionBox.textContent='화면 v'+CLIENT_VERSION+' · 최신 v'+info.version+' · ';
          const refresh=document.createElement('a');
          const url=new URL(location.href);
          url.searchParams.set('refresh',info.version);
          refresh.href=url.href;
          refresh.textContent='새 버전 열기';
          versionBox.append(refresh);
        }
      })
      .catch(()=>{versionBox.textContent='화면 v'+CLIENT_VERSION+' · 최신 버전 확인 실패'});
  }

  // Cache only same-origin public reading pages; no personal records are stored.
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    const assetScript = document.currentScript;
    if (assetScript?.src) {
      const workerURL = new URL('../sw.js', assetScript.src);
      workerURL.searchParams.set('v', new URL(assetScript.src).searchParams.get('v') || 'unversioned');
      navigator.serviceWorker.register(workerURL.href).catch(() => {});
    }
  }
})();

/* 읽기 진행 막대: CSS 스크롤 연동이 그린다. 미지원 브라우저만 --p를 넘긴다. */
(()=>{
  const page=document.querySelector('.compact-lecture,.summary-page');
  if(!page||page.classList.contains('offline-content'))return;
  const bar=document.createElement('div');
  bar.className='read-progress';
  bar.setAttribute('aria-hidden','true');
  (document.querySelector('.site-header')||document.body).append(bar);
  if(window.CSS?.supports?.('animation-timeline:scroll()'))return;
  const set=()=>{const total=document.documentElement.scrollHeight-innerHeight;bar.style.setProperty('--p',String(total>0?Math.min(1,Math.max(0,scrollY/total)):0))};
  addEventListener('scroll',set,{passive:true});addEventListener('resize',set);addEventListener('pageshow',set);set();
})();

// Highlight the section currently being read. Plain anchors work without JS.
(()=>{
  const nav=document.querySelector('.reading-nav');
  if(!nav)return;
  const links=[...nav.querySelectorAll('a[href^="#"]')];
  const sections=links.map(link=>document.getElementById(link.hash.slice(1)));
  let frame=0;
  const update=()=>{
    frame=0;
    // 섹션 제목이 목차 바로 아래 읽는 영역(화면 위쪽 4분의 1)에 들어오면 그 섹션을 현재 위치로 본다.
    const edge=nav.getBoundingClientRect().bottom+Math.max(32,innerHeight*.25);
    let active=0;
    sections.forEach((section,index)=>{if(section&&section.getBoundingClientRect().top<=edge)active=index});
    if(innerHeight+scrollY>=document.documentElement.scrollHeight-2)active=sections.length-1;
    links.forEach((link,index)=>{if(index===active)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current')});
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(update)};
  addEventListener('scroll',schedule,{passive:true});
  addEventListener('resize',schedule);
  addEventListener('pageshow',schedule);
  update();
})();

// 깊이 목차: 섹션과 상세 요약 소제목을 한 시트에 모은다. 링크는 원래 앵커를 그대로 쓴다.
(()=>{
  const nav=document.querySelector('.reading-nav');
  if(!nav||typeof HTMLDialogElement!=='function')return;
  const detailLinks=[...document.querySelectorAll('.detail-toc a[href^="#"]')];
  const sheet=document.createElement('dialog');
  sheet.className='outline-sheet';
  sheet.setAttribute('aria-label','이 강의 전체 목차');
  const list=document.createElement('ol');
  [...nav.querySelectorAll('a[href^="#"]')].forEach(link=>{
    const item=document.createElement('li');
    const copy=link.cloneNode(true);copy.removeAttribute('aria-current');
    item.append(copy);
    if(link.hash==='#lecture-detail'&&detailLinks.length){
      const sub=document.createElement('ol');
      detailLinks.forEach(d=>{const li=document.createElement('li');li.append(d.cloneNode(true));sub.append(li)});
      item.append(sub);
    }
    list.append(item);
  });
  const head=document.createElement('div');head.className='outline-head';
  const title=document.createElement('strong');title.textContent='목차';
  const close=document.createElement('button');close.type='button';close.className='outline-close';close.textContent='닫기';
  head.append(title,close);sheet.append(head,list);
  document.body.append(sheet);
  const current=()=>nav.querySelector('[aria-current="location"]')||nav.querySelector('a');
  const sync=()=>{const active=current();sheet.querySelectorAll(':scope>ol>li>a').forEach(a=>a.classList.toggle('is-current',active&&a.hash===active.hash))};
  window.studyOutlineOpen=()=>{sync();sheet.showModal()};
  close.addEventListener('click',()=>sheet.close());
  sheet.addEventListener('click',event=>{
    if(event.target===sheet){sheet.close();return}
    if(event.target.closest('a[href^="#"]'))sheet.close();
  });
})();

// Keep only the latest unfinished lecture and its section, on this browser.
(()=>{
  const key='study-hub-resume';
  const banner=document.querySelector('.resume-reading');
  const lecture=document.querySelector('main.compact-lecture[data-video-id]');
  if(!banner&&!lecture)return;
  const load=()=>{try{return JSON.parse(localStorage.getItem(key))}catch{return null}};
  const isRead=id=>{try{const ids=JSON.parse(localStorage.getItem('study-hub-read'));return Array.isArray(ids)&&ids.includes(id)}catch{return false}};
  const clear=()=>{try{localStorage.removeItem(key)}catch{}if(banner)banner.hidden=true};
  const refresh=()=>{
    if(!banner)return;
    banner.hidden=true;
    const saved=load();
    if(!saved||typeof saved.id!=='string'||typeof saved.anchor!=='string'||
      !/^(lecture-(overview|detail|comment|sources)|detail-\d+)$/.test(saved.anchor))return;
    if(isRead(saved.id)){clear();return}
    const card=[...document.querySelectorAll('.lecture-card[data-video-id]')].find(card=>card.dataset.videoId===saved.id);
    const link=card?.querySelector('.card-link');if(!link)return;
    const resume=banner.querySelector('[data-resume-link]');
    resume.href=link.getAttribute('href')+'#'+saved.anchor;
    banner.querySelector('[data-resume-title]').textContent=link.textContent;
    banner.querySelector('[data-resume-section]').textContent=typeof saved.label==='string'?saved.label.slice(0,120):'';
    banner.hidden=false;
  };
  banner?.querySelector('[data-resume-clear]').addEventListener('click',clear);
  if(lecture){
    const headings=[...lecture.querySelectorAll('.lecture-section > h2,.detail-body > h3')];
    const save=()=>{
      if(isRead(lecture.dataset.videoId))return;
      if(scrollY<300)return;
      const edge=(document.querySelector('.reading-nav')?.getBoundingClientRect().bottom||0)+80;
      const current=headings.filter(h=>h.getBoundingClientRect().top<=edge).at(-1)||headings[0];
      if(!current)return;
      const anchor=current.id||current.parentElement.id;
      try{localStorage.setItem(key,JSON.stringify({id:lecture.dataset.videoId,anchor,label:current.textContent}))}catch{}
    };
    let timer;
    addEventListener('scroll',()=>{clearTimeout(timer);timer=setTimeout(save,250)},{passive:true});
    addEventListener('pagehide',()=>{clearTimeout(timer);save()});
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')save()});
    document.addEventListener('library-change',()=>{if(isRead(lecture.dataset.videoId)&&load()?.id===lecture.dataset.videoId)clear()});
  }
  document.addEventListener('library-change',refresh);
  addEventListener('pageshow',refresh);
  addEventListener('storage',event=>{if(event.key===key||event.key==='study-hub-read'||event.key===null)refresh()});
  refresh();
})();

// 하단 도구 막대와 검색 팔레트(search.js는 처음 열 때 불러온다). 누른 카드 제목은 상세 제목으로 이어지듯 전환한다.
(()=>{
  const src=document.currentScript?.src;if(!src)return;
  const openSearch=from=>{
    if(window.studySearchOpen)return window.studySearchOpen(from);
    const tag=document.createElement('script');
    tag.src=new URL('search.js?v='+(new URL(src).searchParams.get('v')||''),src).href;
    tag.onload=()=>window.studySearchOpen(from);
    document.head.append(tag);
  };
  addEventListener('click',e=>{const a=e.target.closest?.('.card-link');if(a)a.parentElement.style.viewTransitionName='lecture-title'});
  document.querySelectorAll('[data-search-open]').forEach(b=>{b.hidden=false;b.addEventListener('click',()=>openSearch(b))});
  addEventListener('keydown',event=>{
    const typing=event.target.closest?.('input,textarea,select,[contenteditable="true"]');
    if((event.key==='k'&&(event.metaKey||event.ctrlKey))||(event.key==='/'&&!typing&&!event.metaKey&&!event.ctrlKey)){event.preventDefault();openSearch(document.activeElement)}
  });
  const dock=document.createElement('nav');
  dock.className='dock';dock.setAttribute('aria-label','빠른 이동');
  const paths={outline:'M4 6h16M4 12h10M4 18h13',search:'M10.5 4.5a6 6 0 1 0 0 12a6 6 0 0 0 0-12zM15 15l4 4',view:'M4 19 9.5 5h1L16 19M6.3 14h7.4',top:'M12 19V5M6 11l6-6 6 6'};
  const add=(key,label,run)=>{
    const b=document.createElement('button');b.type='button';b.dataset.dock=key;
    b.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[key]+'"/></svg>';
    const t=document.createElement('span');t.textContent=label;b.append(t);
    b.addEventListener('click',()=>run(b));dock.append(b);
  };
  if(window.studyOutlineOpen)add('outline','목차',()=>window.studyOutlineOpen());
  add('search','검색',openSearch);
  const toggle=document.querySelector('.appearance-toggle');
  if(toggle)add('view','보기',()=>{toggle.focus();setTimeout(()=>{if(toggle.getAttribute('aria-expanded')!=='true')toggle.click()})});
  add('top','맨 위',()=>{scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});document.querySelector('.site-brand')?.focus({preventScroll:true})});
  document.body.append(dock);
  let frame=0;
  const sync=()=>{
    frame=0;
    const foot=document.querySelector('.site-footer');
    const near=foot&&foot.getBoundingClientRect().top<innerHeight-8;
    dock.classList.toggle('is-visible',scrollY>240&&!near);
  };
  addEventListener('scroll',()=>{if(!frame)frame=requestAnimationFrame(sync)},{passive:true});
  addEventListener('pageshow',sync);sync();
})();

// 복습은 공개 요약에서만 가져온다. 본문과 읽던 위치 기록은 건드리지 않는다.
(()=>{
  const overview=document.querySelector('#lecture-overview');
  const body=document.querySelector('#lecture-detail .detail-body');
  const points=overview?.querySelectorAll('.summary-list > li');
  if(!body||!points?.length)return;
  const element=(tag,text)=>{
    const node=document.createElement(tag);
    node.textContent=text;
    return node;
  };
  const jump=element('a','다시 읽을 때는 먼저 떠올려 보기 ↓');
  jump.href='#lecture-recall';
  jump.className='recall-jump';
  const box=document.createElement('aside');
  box.id='lecture-recall';
  box.tabIndex=-1;
  box.setAttribute('aria-labelledby','recall-title');
  const title=element('h2',document.querySelector('.reading-path p')?.textContent||'무엇이 마음에 남았나요?');
  title.id='recall-title';
  box.append(title,element('p','가까운 사람에게 이 강의를 들려준다면 어떻게 이야기할까요? 먼저 내 말로 설명해 보고, 아래에서 한 가지씩 확인해 봅니다.'));
  points.forEach((point,i)=>{
    const copy=point.cloneNode(true);
    const label=copy.querySelector('.point-label');
    const cue=label?.textContent.trim();
    label?.remove();
    const row=document.createElement('details');
    const answer=copy.textContent.trim();
    const hint=cue||answer.split(/\s+/).slice(0,3).join(' ');
    row.append(element('summary',(i+1)+'. '+hint+(!cue&&hint!==answer?'…':'')),element('p',answer));
    box.append(row);
  });
  box.append(element('p','어떤 장면이 떠오르나요? 비슷한 일이 다시 생기면 나는 무엇을 다르게 해 볼 수 있을까요?'));
  const back=element('a','본문에서 다시 짚어 보기 ↑');
  back.href='#lecture-detail';
  box.append(back);
  body.after(box);
  overview.append(jump);
})();

// 질문 도식은 스크립트가 없을 때 본문으로 곧장 연결된다.
(()=>{
  const map=document.querySelector('.reading-path');
  if(!map)return;
  const links=[...map.querySelectorAll('[data-reading-step]')];
  const headings=links.map(link=>document.getElementById(link.hash.slice(1)));
  if(!links.length||headings.some(h=>!h?.nextElementSibling?.matches('p')))return;
  function button(label){
    const b=document.createElement('button');
    b.type='button';
    b.textContent=label;
    return b;
  }
  const panel=document.createElement('div');
  panel.className='path-panel';
  panel.hidden=true;
  const excerpt=document.createElement('div');
  excerpt.setAttribute('aria-live','polite');
  excerpt.setAttribute('aria-atomic','true');
  const title=document.createElement('strong');
  const text=document.createElement('p');
  excerpt.append(title,text);
  const controls=document.createElement('div');
  const prev=button('이전'),next=button('다음'),close=button('접기');
  const read=document.createElement('a');
  read.textContent='본문 읽기';
  controls.append(prev,next,read,close);
  panel.append(excerpt,controls);
  map.append(panel);
  let current=-1;
  const steps=links.map((link,i)=>{
    const b=button(link.textContent);
    b.setAttribute('aria-pressed','false');
    b.onclick=()=>show(i);
    link.replaceWith(b);
    return b;
  });
  function show(i){
    current=i;
    steps.forEach((b,n)=>b.setAttribute('aria-pressed',String(n===i)));
    const h=headings[i];
    title.textContent=(i+1)+' / '+steps.length+' · '+h.textContent;
    const p=h.nextElementSibling;
    text.textContent=(p.querySelector('mark')||p).textContent;
    const list=p.nextElementSibling;
    if(list?.matches(".detail-points")){
      const labels=[...list.querySelectorAll(".point-label")].map(el=>el.textContent);
      if(labels.length)text.textContent+=" "+labels.join(" → ");
    }
    read.href=links[i].hash;
    prev.disabled=i===0;
    next.disabled=i===steps.length-1;
    panel.hidden=false;
  }
  prev.onclick=()=>show(current-1);
  next.onclick=()=>show(current+1);
  function dismiss(){
    panel.hidden=true;
    steps[current].setAttribute('aria-pressed','false');
    steps[current].focus();
  }
  close.onclick=dismiss;
  map.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!panel.hidden)dismiss();
  });
})();
