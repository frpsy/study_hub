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
