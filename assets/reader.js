if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register(new URL('../sw.js', document.currentScript.src));
}

// Preserve links shared before the reading layout changed.
function showLinkedSection() {
  const target = document.getElementById(location.hash.slice(1));
  const notes = target?.closest('details');
  if (notes && !notes.open) {
    notes.open = true;
    target.scrollIntoView();
  }
}
// Open before native fragment navigation, including repeat visits to the same hash.
document.querySelector('.byline .jump')?.addEventListener('click', event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  document.getElementById('lecture-overview').open = true;
});
showLinkedSection();
window.addEventListener('hashchange', showLinkedSection);

// The static edition remains readable and linked without clipboard access.
const controls = document.getElementById('copy-controls')?.content;
const statusMessage = document.querySelector('.copy-status');
let resetStatus;
async function copyText(text, message) {
  clearTimeout(resetStatus);
  statusMessage.textContent = '';
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const manual = controls.querySelector('dialog').cloneNode(true);
    const field = manual.querySelector('textarea');
    field.value = text;
    manual.addEventListener('close', () => manual.remove(), {once: true});
    statusMessage.after(manual);
    manual.showModal();
    field.focus();
    field.select();
    return;
  }
  statusMessage.textContent = message;
  resetStatus = setTimeout(() => { statusMessage.textContent = ''; }, 2200);
}

function prepareCopy(panel) {
  if (!panel.open || panel.querySelector('.copy-all')) return;
  const all = controls.querySelector('.copy-all').cloneNode(true);
  const summary = panel.querySelector('.synopsis');
  const list = summary || panel.querySelector('.stamps');
  const name = summary ? '요약' : '타임스탬프';
  all.append(name + ' 전체 복사');
  list.before(all);
  const lines = [];
  for (const row of list.children) {
    const anchor = row.querySelector('a');
    if (!anchor) {
      if (row.matches('h3') && lines.length) lines.push('');
      lines.push(row.textContent);
      continue;
    }
    const time = anchor.querySelector('time').textContent;
    const title = anchor.querySelector('span').textContent;
    lines.push(time + ' ' + title);
    const button = controls.querySelector('.copy-link').cloneNode(true);
    button.title = '이 시점의 영상 링크 복사';
    button.setAttribute('aria-label', time + ' ' + title + ' 영상 링크 복사');
    button.addEventListener('click', () => copyText(anchor.href, time + ' 영상 링크를 복사했어요'));
    row.append(button);
  }
  all.addEventListener('click', () => copyText(lines.join('\n'), name + ' 전체를 복사했어요'));
}
for (const panel of document.querySelectorAll('#lecture-overview, #lecture-comment')) {
  panel.addEventListener('toggle', () => prepareCopy(panel));
  prepareCopy(panel);
}
