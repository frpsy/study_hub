const progress = document.querySelector('#progress');
const resume = document.querySelector('#resume');
const root = new URL('../', document.currentScript.src);
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register(new URL('sw.js', root));
}
if (progress) {
  const headings = [...document.querySelectorAll('h3[id]')];
  function updateReading() {
    const distance = document.documentElement.scrollHeight - innerHeight;
    progress.style.transform = 'scaleX(' + Math.min(1, scrollY / Math.max(distance, 1)) + ')';
    const section = headings.filter(item => item.getBoundingClientRect().top <= 100).pop();
    if (section) {
      try {
        localStorage.setItem('reader-position', location.pathname + '#' + section.id);
      } catch {}
    }
  }
  addEventListener('scroll', updateReading, {passive: true});
  addEventListener('resize', updateReading);
  updateReading();
} else if (resume) {
  try {
    const previous = JSON.parse(localStorage.getItem('study-hub-resume'));
    const fallback = previous ? 'lectures/' + previous.id + '.html#' + previous.anchor : '';
    const saved = new URL(localStorage.getItem('reader-position') || fallback, root);
    const link = [...document.querySelectorAll('nav a')].find(item => item.href === saved.origin + saved.pathname);
    if (link && /^#(detail-\d+|lecture-(overview|detail|comment|sources))$/.test(saved.hash)) {
      resume.href = saved.href;
      resume.textContent = link.querySelector('strong').textContent + ' 이어 읽기';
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
function openTarget() {
  const target = document.querySelector('#timeline');
  if (target && ['#timeline', '#lecture-comment', '#lecture-sessions'].includes(location.hash)) target.open = true;
  if (progress && location.hash === '#lecture-detail') document.querySelector('#lecture-detail details').open = true;
}
addEventListener('hashchange', openTarget);
openTarget();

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
