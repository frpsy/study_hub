const progress = document.querySelector('#progress');
const resume = document.querySelector('#resume');
const root = new URL('../', document.currentScript.src);
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register(new URL('sw.js', root));
}
if (progress) {
  const headings = [...document.querySelectorAll('h3[id]')];
  const end = document.querySelector('#practice');
  const edge = document.querySelector('.reading-edge');
  let previousSection;
  function updateReading() {
    const offset = Math.max(0, scrollY);
    const distance = end.getBoundingClientRect().bottom + scrollY - innerHeight;
    const fraction = Math.min(1, offset / Math.max(distance, 1));
    progress.style.setProperty('--fraction', fraction);
    const threshold = edge.offsetHeight + 72;
    const section = headings.filter(item => item.getBoundingClientRect().top <= threshold).pop();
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
    const chapter = [...document.querySelectorAll('#results a')].find(a => a.href === saved.href);
    const labels = {
      '#lecture-overview': '핵심 요약', '#lecture-detail': '상세 요약',
      '#lecture-comment': '타임스탬프', '#lecture-sources': '강의 자료'
    };
    const title = saved.hash && (chapter?.textContent || labels[saved.hash]);
    const link = [...document.querySelectorAll('nav a')].find(item => item.href === saved.origin + saved.pathname);
    if (link && title) {
      resume.href = saved.href;
      const name = link.querySelector('strong').textContent;
      const sections = chapter?.parentElement.querySelectorAll('a[href*="#detail-"]');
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
function filterLessons() {
  if (!query) return;
  const term = query.value.replace(/\s/g, '').toLowerCase();
  const only = savedOnly.getAttribute('aria-pressed') === 'true';
  for (const card of cards) {
    const text = (card.querySelector('a').textContent + card.dataset.terms).replace(/\s/g, '').toLowerCase();
    card.hidden = !text.includes(term) || (only && !card.querySelector('[aria-pressed=true]'));
  }
  document.querySelector('#empty').hidden = cards.some(card => !card.hidden);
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
    writeSetting('reader-save-' + button.dataset.save, String(active));
    filterLessons();
  };
}
addEventListener('pageshow', () => {
  for (const button of buttons) updateSave(button, readSetting('reader-save-' + button.dataset.save) === 'true');
  filterLessons();
});
if (query) {
  query.oninput = filterLessons;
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
function updateTopButton() {
  backTop.hidden = scrollY < innerHeight * 0.85;
}
backTop.onclick = () => {
  document.querySelector('header').focus({preventScroll: true});
  if (location.hash) history.replaceState(history.state, '', location.pathname + location.search);
  scrollTo({top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
};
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

const normalize = text => text.toLowerCase().replace(/\s/g, '');
function showResults() {
  const term = normalize(find.value);
  const likes = panel.dataset.mode === 'likes';
  let count = 0;
  for (const item of results.children) {
    const [lesson, ...parts] = item.querySelectorAll('a');
    for (const part of parts) part.hidden = !term || !normalize(part.textContent).includes(term);
    item.hidden = likes
      ? readSetting('reader-save-' + item.dataset.lesson) !== 'true'
      : !normalize(lesson.textContent).includes(term) && parts.every(part => part.hidden);
    if (!item.hidden) count++;
  }
  empty.hidden = count > 0;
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
find.addEventListener('input', showResults);
for (const button of dock.querySelectorAll('button')) {
  button.onclick = () => {
    const mode = button.dataset.panel;
    if (mode === 'home') return location.assign(new URL('index.html', root));
    panel.dataset.mode = mode;
    document.querySelector('#panel-title').textContent = button.getAttribute('aria-label');
    preferences.hidden = mode !== 'settings';
    results.hidden = !preferences.hidden;
    find.hidden = mode !== 'search';
    find.value = '';
    empty.hidden = true;
    if (preferences.hidden) showResults();
    panel.showModal();
    syncSearchViewport();
    panel.scrollTop = 0;
    if (!find.hidden) find.focus();
  };
}
document.querySelector('#dismiss').onclick = () => panel.close();
panel.addEventListener('click', event => {
  if (event.target === panel) {
    const rect = panel.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) panel.close();
  }
  if (event.target.closest('a')) panel.close();
});
for (const bar of ['header', 'dock']) {
  const control = document.querySelector('#show-' + bar);
  const apply = hidden => {
    document.documentElement.classList.toggle('hide-' + bar, hidden);
    control.checked = !hidden;
  };
  control.onchange = () => {
    apply(!control.checked);
    writeSetting('reader-hide-' + bar, String(!control.checked));
  };
  addEventListener('pageshow', () => apply(readSetting('reader-hide-' + bar) === 'true'));
}
