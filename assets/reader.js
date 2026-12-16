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
showLinkedSection();
window.addEventListener('hashchange', showLinkedSection);
