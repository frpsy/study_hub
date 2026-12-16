const normalize = text => text.normalize('NFC').toLowerCase().replace(/\s/g, '');
let returningToTop = false;
const progress = document.querySelector('#progress');
const resume = document.querySelector('#resume');
const root = new URL('../', document.currentScript.src);
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register(new URL('sw.js', root));
}
if (progress) {
  const headings = [...document.querySelectorAll('#lecture-detail h3[id]')];
  const chapters = document.querySelector('#chapters') || document.createElement('ol');
  const links = [...document.querySelectorAll('.jump a')];
  const detail = links.findIndex(link => link.hash === '#lecture-detail');
  links.splice(detail + 1, 0, ...document.querySelectorAll('#outline a'));
  for (const link of links) {
    const li = document.createElement('li');
    li.append(link.cloneNode(true));
    chapters.append(li);
  }
  const anchors = [...chapters.querySelectorAll('a')];
  const targets = anchors.map(a => document.querySelector(a.hash));
  let current;
  const end = document.querySelector('#practice');
  const edge = document.querySelector('.reading-edge');
  let previousSection;
  function updateReading() {
    const offset = Math.max(0, scrollY);
    const distance = end.getBoundingClientRect().bottom + scrollY - innerHeight;
    const fraction = Math.min(1, offset / Math.max(distance, 1));
    progress.style.setProperty('--fraction', fraction);
    const threshold = edge.offsetHeight + 72;
    const index = targets.findLastIndex(item => item.getBoundingClientRect().top <= threshold);
    if (current !== index) {
      anchors[current]?.removeAttribute('aria-current');
      anchors[index]?.setAttribute('aria-current', 'location');
      current = index;
    }
    if (returningToTop) {
      if (offset === 0) returningToTop = false;
      return;
    }
    const section = targets[index];
    if (!headings.includes(section)) return;
    if (section && previousSection !== section) {
      previousSection = section;
      writeSetting('reader-position', location.pathname + '#' + section.id);
    }
  }
  addEventListener('scroll', updateReading, {passive: true});
  addEventListener('resize', updateReading);
  addEventListener('pageshow', updateReading);
  new ResizeObserver(updateReading).observe(document.body);
  updateReading();
} else if (resume) {
  addEventListener('pageshow', refreshResume);
  document.querySelector('#clear-resume')?.addEventListener('click', () => {
    const keys = ['reader-position', 'study-hub-resume'];
    const saved = keys.map(key => readSetting(key));
    for (const key of keys) {
      try { localStorage.removeItem(key); } catch {}
    }
    resume.hidden = true;
    offerUndo('이어 읽기를 지웠습니다', () => {
      keys.forEach((key, index) => {
        if (saved[index]) writeSetting(key, saved[index]);
      });
      refreshResume();
      resume.focus({preventScroll:true});
    });
  });
}
function refreshResume() {
  resume.hidden = true;
  try {
    let position = readSetting('reader-position');
    if (!position) {
      const previous = JSON.parse(readSetting('study-hub-resume'));
      if (!previous) return;
      position = 'lectures/' + previous.id + '.html#' + previous.anchor;
    }
    const saved = new URL(position, root);
    const chapter = [...document.querySelectorAll('#results a')].find(a => (a.dataset.original || a.href) === saved.href);
    const labels = {
      '#lecture-overview': '핵심 요약', '#lecture-detail': '상세 요약',
      '#lecture-comment': '타임스탬프', '#lecture-sources': '강의 자료'
    };
    const title = saved.hash && (chapter?.dataset.title || chapter?.textContent || labels[saved.hash]);
    const link = [...document.querySelectorAll('article > a')].find(item => item.origin === saved.origin && item.pathname === saved.pathname);
    if (link && title) {
      resume.href = saved.href;
      const name = link.querySelector('strong').textContent;
      const sections = chapter?.parentElement.querySelectorAll('a + a');
      const index = sections ? [...sections].indexOf(chapter) + 1 : 0;
      resume.querySelector('b').textContent = index ? name + ' · ' + index + ' / ' + sections.length : name;
      resume.querySelector('strong').textContent = title;
      resume.hidden = false;
    }
  } catch {}
}

function readSetting(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function writeSetting(key, value) {
  try { localStorage.setItem(key, value); } catch { /* Keep controls usable for this visit. */ }
}
const query = document.querySelector('#query');
const savedOnly = document.querySelector('#saved');
const cards = [...document.querySelectorAll('article[data-key]')];
// The full text is fetched once on demand. Title and heading search also work without it.
const indexUrl = new URL('reader-index.json', root);
indexUrl.search = new URL(document.currentScript.src).search;
let passages, loading, searchFailed = false;
function loadPassages() {
  if (passages || loading || searchFailed) return;
  loading = fetch(indexUrl).then(response => {
    if (!response.ok) throw new Error();
    return response.json();
  }).then(data => { passages = data; }).catch(() => { searchFailed = true; }).finally(() => {
    loading = null;
    if (query?.value) filterLessons();
    if (panel.open && panel.dataset.mode === 'search') showResults();
  });
}
addEventListener('online', () => {
  if (searchFailed) {
    searchFailed = false;
    loadPassages();
  }
});
const lessons = [...document.querySelectorAll('#results li')].map(item => {
  const [link, ...parts] = item.querySelectorAll('a');
  const sections = parts.map(part => ({part, title: part.textContent, href: part.href}));
  return {item, sections, key: item.dataset.lesson, text: normalize(link.textContent + item.dataset.terms)};
});

function searchLesson(lesson, term) {
  const hits = [];
  if (!term) return {visible:true, hits};
  lesson.sections.forEach(({title, href}, i) => {
    if (normalize(title).includes(term)) {
      hits.push({i, title, href});
      return;
    }
    const paragraphs = passages?.[lesson.key]?.[i] || [];
    const j = paragraphs.findIndex(text => normalize(text).includes(term));
    if (j < 0) return;
    const text = paragraphs[j];
    const start = normalize(text).indexOf(term);
    const positions = [...text.matchAll(/\S/g)].map(m => m.index);
    const left = positions[start];
    const right = positions[start + term.length - 1] + 1;
    const url = new URL(href);
    url.hash = 'passage-' + (i + 1) + '-' + (j + 1);
    hits.push({i, title, href:url.href, text, left, right});
  });
  return {visible: lesson.text.includes(term) || hits.length > 0, hits};
}
function renderHit(link, hit) {
  link.href = hit.href;
  link.textContent = hit.title;
  if (!hit.text) return;
  const {text, left, right} = hit;
  const snippet = document.createElement('span');
  snippet.className = 'snippet';
  const mark = document.createElement('mark');
  mark.textContent = text.slice(left, right);
  snippet.append((left > 18 ? '…' : '') + text.slice(Math.max(0, left - 18), left),
    mark, text.slice(right, right + 26) + (right + 26 < text.length ? '…' : ''));
  link.append(snippet);
}
function resultCount(count, term) {
  if (term && loading) return '본문 검색 중';
  return count + '개' + (term && searchFailed ? ' · 본문 제외' : '');
}

function filterLessons() {
  if (!query) return;
  const term = normalize(query.value);
  if (!term && !document.querySelector('#panel').open) searchFailed = false;
  if (term) loadPassages();
  const only = savedOnly.getAttribute('aria-pressed') === 'true';
  for (const lesson of lessons) {
    const card = cards.find(node => node.dataset.key === lesson.key);
    const link = card.querySelector('a');
    const {visible, hits} = searchLesson(lesson, term);
    card.hidden = !visible || (only && !card.querySelector('[aria-pressed=true]'));
    hits.sort((a, b) => Boolean(a.text) - Boolean(b.text));
    const destination = new URL(link.href);
    destination.hash = hits.length && !lesson.text.includes(term) ? new URL(hits[0].href).hash : '';
    link.href = destination.href;
    card.querySelector('.matches')?.remove();
    if (hits.length) {
      const matches = document.createElement('div');
      matches.className = 'matches';
      for (const part of hits) {
        const jump = document.createElement('a');
        renderHit(jump, part);
        matches.append(jump);
      }
      card.append(matches);
    }
  }
  const count = cards.filter(card => !card.hidden).length;
  const counter = document.querySelector('#count');
  if (counter) counter.textContent = resultCount(count, term);
  document.querySelector('#empty').hidden = count > 0 || Boolean(term && loading);
  const filters = {term: query.value, only};
  try { history.replaceState({...history.state, filters}, ''); } catch {}
  try { sessionStorage.setItem('reader-list', JSON.stringify(filters)); } catch {}
}
const undo = document.querySelector('.undo');
let undoTimer;
function offerUndo(message, restore) {
  if (!undo) return;
  clearTimeout(undoTimer);
  undo.hidden = false;
  undo.querySelector('span').textContent = message;
  undo.querySelector('button').onclick = () => {
    undo.hidden = true;
    restore();
  };
  undoTimer = setTimeout(() => { undo.hidden = true; }, 7000);
}
function updateSave(button, active) {
  button.setAttribute('aria-pressed', String(active));
  button.title = active ? '좋아요 취소' : '좋아요';
}
const buttons = document.querySelectorAll('[data-save]');
for (const button of buttons) {
  button.onclick = () => {
    const active = button.getAttribute('aria-pressed') !== 'true';
    updateSave(button, active);
    const key = 'reader-save-' + button.dataset.save;
    writeSetting(key, String(active));
    filterLessons();
    if (!active && savedOnly?.getAttribute('aria-pressed') === 'true') {
      offerUndo('좋아요를 취소했습니다', () => {
        updateSave(button, true);
        writeSetting(key, 'true');
        filterLessons();
        button.focus();
      });
    }
  };
}
addEventListener('pageshow', () => {
  for (const button of buttons) updateSave(button, readSetting('reader-save-' + button.dataset.save) === 'true');
  filterLessons();
});
if (query) {
  let filters = history.state?.filters;
  if (!filters && location.hash === '#library') {
    try { filters = JSON.parse(sessionStorage.getItem('reader-list')); } catch {}
  }
  if (filters) {
    query.value = filters.term;
    savedOnly.setAttribute('aria-pressed', String(filters.only));
  }
  const map = document.querySelector('.map');
  document.addEventListener('click', event => {
    if (map && !map.contains(event.target)) map.open = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && map?.open) {
      map.open = false;
      map.querySelector('summary').focus();
    }
  });
  query.oninput = filterLessons;
  query.onkeydown = event => {
    if (event.key === 'Enter' && !event.isComposing) query.blur();
  };
  savedOnly.onclick = () => {
    savedOnly.setAttribute('aria-pressed', String(savedOnly.getAttribute('aria-pressed') !== 'true'));
    filterLessons();
  };
  document.querySelector('#reset').onclick = () => {
    query.value = '';
    savedOnly.setAttribute('aria-pressed', 'false');
    filterLessons();
    query.focus();
  };
}
if (progress) {
  for (const link of document.querySelectorAll('main a[href="../index.html"]')) link.hash = 'library';
}
function openTarget(hash) {
  if (!progress) return;
  if (['#timeline', '#lecture-comment', '#lecture-sessions'].includes(hash)) {
    document.querySelector('#timeline').open = true;
  }
  if (hash === '#outline') document.querySelector('#outline').open = true;
  if (hash === '#lecture-sources') document.querySelector(hash).open = true;
}
document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (link) openTarget(link.hash);
});
addEventListener('hashchange', () => openTarget(location.hash));
openTarget(location.hash);

function commentText() {
  const times = new Map();
  for (const link of document.querySelectorAll('#timeline a')) {
    const seconds = Number(new URL(link.href).searchParams.get('t').replace('s', ''));
    const stamp = link.querySelector('time').textContent;
    const title = link.textContent.slice(stamp.length).trim();
    times.set(seconds, stamp.padStart(5, '0') + ' ' + title);
  }
  return [...times.entries()].sort(([a], [b]) => a - b).map(([, line]) => line).join('\n');
}

const copyTimes = document.querySelector('#copy-times');
if (copyTimes) {
  const status = document.querySelector('#copy-status');
  const manual = document.querySelector('#lecture-comment textarea');
  let timer;
  copyTimes.onclick = async () => {
    clearTimeout(timer);
    const text = commentText();
    manual.hidden = true;
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = '복사했습니다';
      timer = setTimeout(() => { status.textContent = ''; }, 2000);
    } catch {
      manual.value = text;
      manual.hidden = false;
      manual.focus();
      manual.select();
      status.textContent = '선택한 내용을 복사해 주세요';
    }
  };
}

const backTop = document.querySelector('#back-top');
function positionTopButton() {
  const header = document.querySelector('header');
  if (document.documentElement.classList.contains('hide-header')) document.body.append(backTop);
  else header.insertBefore(backTop, header.lastElementChild);
}
positionTopButton();
function updateTopButton() {
  backTop.hidden = scrollY < innerHeight * 0.85;
}
backTop.onclick = () => {
  document.querySelector('header').focus({preventScroll: true});
  if (location.hash) history.replaceState(history.state, '', location.pathname + location.search);
  returningToTop = true;
  scrollTo({top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
};
for (const type of ['pointerdown', 'touchstart', 'wheel', 'keydown', 'scrollend']) {
  addEventListener(type, () => { returningToTop = false; }, {passive:true});
}
addEventListener('scroll', updateTopButton, {passive: true});
addEventListener('resize', updateTopButton);
addEventListener('pageshow', updateTopButton);
updateTopButton();

const panel = document.querySelector('#panel');
const find = document.querySelector('#find');
const results = document.querySelector('#results');
const empty = document.querySelector('#no-results');
const preferences = document.querySelector('#preferences');
const dock = document.querySelector('.dock');
dock.querySelector(progress ? '[data-panel=lessons]' : '[data-panel=home]').setAttribute('aria-current', 'page');


function showResults() {
  const term = normalize(find.value);
  if (term) loadPassages();
  const likes = panel.dataset.mode === 'likes';
  let count = 0;
  for (const lesson of lessons) {
    const {item, sections, key} = lesson;
    const {visible, hits} = searchLesson(lesson, term);
    for (const [i, {part, title, href}] of sections.entries()) {
      const hit = hits.find(match => match.i === i);
      part.hidden = !hit;
      if (hit) {
        part.dataset.original = href;
        part.dataset.title = title;
        renderHit(part, hit);
      }
    }
    item.hidden = likes ? readSetting('reader-save-' + key) !== 'true' : !visible;
    if (!item.hidden) count++;
  }
  const found = document.querySelector('#found');
  if (found) found.textContent = resultCount(count, term);
  empty.hidden = count > 0 || Boolean(term && loading);
  empty.textContent = likes ? '하트를 누른 강의가 여기에 표시됩니다.' : '검색 결과가 없습니다.';
}
// Mobile keyboards resize the visible viewport independently of the layout viewport.
const visibleViewport = window.visualViewport;
function syncSearchViewport() {
  if (!visibleViewport || !panel.open || panel.dataset.mode !== 'search') return;
  panel.style.setProperty('--visible-top', visibleViewport.offsetTop + 'px');
  panel.style.setProperty('--visible-height', visibleViewport.height + 'px');
}
visibleViewport?.addEventListener('resize', syncSearchViewport);
visibleViewport?.addEventListener('scroll', syncSearchViewport);
find.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.isComposing) find.blur();
});
find.addEventListener('input', () => {
  showResults();
  panel.scrollTop = 0;
});
function openPanel(mode, title) {
  panel.dataset.mode = mode;
  document.querySelector('#panel-title').textContent = title;
  preferences.hidden = mode !== 'settings';
  document.querySelector('#chapters')?.toggleAttribute('hidden', mode !== 'contents');
  results.hidden = ['settings', 'contents'].includes(mode);
  document.querySelector('#found')?.toggleAttribute('hidden', results.hidden);
  find.hidden = mode !== 'search';
  find.value = '';
  if (mode === 'search') searchFailed = false;
  empty.hidden = true;
  if (!results.hidden) showResults();
  panel.showModal();
  syncSearchViewport();
  panel.scrollTop = 0;
  if (!find.hidden) find.focus();
  if (mode === 'contents') panel.querySelector('[aria-current]')?.scrollIntoView({block:'center'});
}
for (const button of dock.querySelectorAll('button')) {
  button.onclick = () => {
    const mode = button.dataset.panel;
    if (mode === 'home') return location.assign(new URL('index.html', root));
    if (mode === 'lessons' && query) {
      document.querySelector('#library').scrollIntoView();
      return;
    }
    openPanel(mode, button.getAttribute('aria-label'));
  };
}
document.querySelector('#contents')?.addEventListener('click', () => openPanel('contents', '강의 목차'));
const sizes = document.querySelectorAll('button[data-size]');
function setSize(size) {
  if (document.documentElement.dataset.size !== size) {
    const edge = document.querySelector('.reading-edge').offsetHeight;
    const anchor = progress && [...document.querySelectorAll('#lecture-detail > *, #practice, #lecture-comment, #lecture-sources')]
      .find(node => node.getBoundingClientRect().bottom > edge);
    const before = anchor && anchor.getBoundingClientRect();
    document.documentElement.dataset.size = size;
    if (anchor && before.top < innerHeight && scrollY > 0) {
      const after = anchor.getBoundingClientRect();
      const ratio = Math.max(0, (edge - before.top) / Math.max(before.height, 1));
      scrollBy(0, after.top - before.top + ratio * (after.height - before.height));
    }
  }
  for (const button of sizes) button.setAttribute('aria-pressed', String(button.dataset.size === size));
}
for (const button of sizes) button.onclick = () => {
  setSize(button.dataset.size);
  writeSetting('reader-size', button.dataset.size);
};
addEventListener('pageshow', () => setSize(readSetting('reader-size') || 'normal'));
addEventListener('storage', event => {
  if (event.key === 'reader-position' && resume) refreshResume();
  if (event.key?.startsWith('reader-save-')) {
    for (const button of buttons) {
      if (event.key === 'reader-save-' + button.dataset.save) updateSave(button, event.newValue === 'true');
    }
    filterLessons();
    if (panel.open && panel.dataset.mode === 'likes') showResults();
  }
});
document.querySelector('#dismiss').onclick = () => panel.close();
panel.addEventListener('click', event => {
  if (event.target === panel) {
    const rect = panel.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) panel.close();
  }
  const link = event.target.closest('a');
  if (link) {
    panel.close();
    if (link.hash && link.pathname === location.pathname) openTarget(link.hash);
  }
});
for (const bar of ['header', 'dock']) {
  const control = document.querySelector('#show-' + bar);
  const apply = hidden => {
    document.documentElement.classList.toggle('hide-' + bar, hidden);
    control.checked = !hidden;
    if (bar === 'header') positionTopButton();
  };
  control.onchange = () => {
    apply(!control.checked);
    writeSetting('reader-hide-' + bar, String(!control.checked));
  };
  addEventListener('pageshow', () => apply(readSetting('reader-hide-' + bar) === 'true'));
}
