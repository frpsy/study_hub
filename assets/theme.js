/* 보기 설정: 글자 크기만 고른다. 색은 밝은 테마 하나로 고정했다(2026-12-13 사용자 요청).
   머리말의 인라인 스크립트가 스타일보다 먼저 저장된 글자 크기를 적용한다. */
(()=>{
  'use strict';
  const root=document.documentElement;
  const key='study-site-text-size';
  const fallback='md';
  const apply=()=>{
    const value=root.dataset.textSize||fallback;
    document.querySelectorAll('.text-size').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.textSize===value)));
  };
  const settings=document.querySelector('.header-settings');
  if(settings){
    const toggle=settings.querySelector('.appearance-toggle');
    const panel=settings.querySelector('#appearance-panel');
    const setOpen=open=>{
      panel.hidden=!open;
      toggle.setAttribute('aria-expanded',String(open));
    };
    toggle.addEventListener('click',()=>setOpen(panel.hidden));
    document.addEventListener('click',event=>{
      if(!settings.contains(event.target))setOpen(false);
    });
    document.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&!panel.hidden){
        setOpen(false);
        toggle.focus();
      }
    });
    settings.querySelectorAll('.text-size').forEach(button=>button.addEventListener('click',()=>{
      const value=button.dataset.textSize;
      if(value===fallback)delete root.dataset.textSize;else root.dataset.textSize=value;
      try{if(value===fallback)localStorage.removeItem(key);else localStorage.setItem(key,value)}catch{}
      apply();
    }));
  }
  const restore=()=>{
    try{
      const value=localStorage.getItem(key)||fallback;
      if(value===fallback||!['sm','lg'].includes(value))delete root.dataset.textSize;else root.dataset.textSize=value;
    }catch{}
    apply();
  };
  addEventListener('pageshow',restore);
  addEventListener('storage',event=>{
    if(event.key===null||event.key===key)restore();
  });
  apply();
})();
