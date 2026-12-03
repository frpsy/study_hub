// 강의 화면의 도식·타임라인 상호작용. 상세 요약 본문은 건드리지 않는다.
// 이 파일이 없거나 실패해도 서버가 그린 내용은 전부 그대로 보인다. 아무것도 저장하지 않는다.
(() => {
  'use strict';
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const button = (label, pressed) => {
    const node = make('button', 'ix-choice', label);
    node.type = 'button';
    node.setAttribute('aria-pressed', String(pressed));
    return node;
  };
  const choiceGroup = (name, labels, onPick) => {
    const group = make('div', 'ix-choices');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', name);
    const buttons = labels.map((label, index) => {
      const node = button(label, index === 0);
      node.addEventListener('click', () => {
        buttons.forEach(other => other.setAttribute('aria-pressed', String(other === node)));
        onPick(index);
      });
      return node;
    });
    group.append(...buttons);
    return group;
  };

  // 도식 전환: '전체'가 기본이고, 고르면 그 항목만 크게 본다.
  document.querySelectorAll('.lecture-figure[data-mode="switch"]').forEach(figure => {
    const list = figure.querySelector('.figure-items');
    const items = [...list.children];
    const names = items.map(item => item.querySelector('strong').textContent);
    const title = figure.querySelector('.figure-title').textContent;
    list.before(choiceGroup(title, ['전체', ...names], picked => {
      items.forEach((item, index) => { item.hidden = picked !== 0 && index !== picked - 1; });
      list.classList.toggle('is-focused', picked !== 0);
    }));
  });

  // 점검 목록: 눌러서 표시만 한다. 저장하지 않으므로 페이지를 다시 열면 비어 있다.
  document.querySelectorAll('.lecture-figure[data-mode="check"]').forEach(figure => {
    const items = [...figure.querySelector('.figure-items').children];
    const status = make('p', 'ix-status');
    status.setAttribute('role', 'status');
    const boxes = items.map(item => {
      const label = make('label', 'ix-check');
      const box = make('input');
      box.type = 'checkbox';
      const body = make('span', 'ix-check-body');
      body.append(...item.childNodes);
      label.append(box, body);
      item.append(label);
      return box;
    });
    const update = () => {
      const done = boxes.filter(box => box.checked).length;
      status.textContent = `${boxes.length}개 중 ${done}개 표시 · 이 표시는 저장하지 않습니다.`;
    };
    boxes.forEach(box => box.addEventListener('change', update));
    figure.append(status);
    update();
  });

  // 기간 눈금: 서버는 모든 구간을 글로 보여 주고, 여기서는 고른 시점의 구간 하나를 보여 준다.
  document.querySelectorAll('.lecture-slider').forEach(slider => {
    const stages = [...slider.querySelectorAll('.slider-stages>li')];
    const max = Number(slider.dataset.max);
    const unit = slider.dataset.unit;
    // 눈금의 이름은 제목으로 고정하고, 고른 시점은 aria-valuetext가 읽어 준다.
    const label = make('p', 'ix-slider-label');
    label.setAttribute('aria-hidden', 'true');
    const range = make('input', 'ix-range');
    range.type = 'range';
    range.setAttribute('aria-label', slider.querySelector('.slider-title').textContent);
    range.min = '1';
    range.max = String(max);
    range.value = '1';
    const update = () => {
      const now = Number(range.value);
      const current = stages.filter(stage => Number(stage.dataset.from) <= now).pop();
      stages.forEach(stage => { stage.hidden = stage !== current; });
      label.textContent = `${now}${unit}째`;
      range.setAttribute('aria-valuetext', `${now}${unit}째. ${current.querySelector('span').textContent}`);
    };
    range.addEventListener('input', update);
    slider.querySelector('.slider-stages').before(label, range);
    update();
  });

  // 타임라인 찾기: 원문(pre)은 그대로 두고, 같은 줄을 읽어 검색·분류 목록을 하나 더 만든다.
  const explorer = document.querySelector('[data-timeline-explorer]');
  const source = document.querySelector('#comment');
  if (!explorer || !source) return;
  const rows = [];
  let group = null;
  for (const raw of source.textContent.split('\n')) {
    const line = raw.trim();
    const heading = line.match(/^■\s*\d+\.\s*(.+)$/);
    if (heading) { group = heading[1]; continue; }
    if (line.startsWith('■') || line.startsWith('—')) { group = null; continue; }
    const entry = line.match(/^(\d{1,2}(?::\d{2}){1,2})\s+(.+)$/);
    if (group && entry) rows.push({group, time: entry[1], title: entry[2]});
  }
  if (!rows.length) return;
  const watch = explorer.dataset.watch;
  const list = make('ul', 'ix-timeline');
  list.setAttribute('role', 'list');
  for (const row of rows) {
    const item = make('li');
    const link = make(watch ? 'a' : 'span', 'ix-row');
    if (watch) {
      const seconds = row.time.split(':').reduce((total, part) => total * 60 + Number(part), 0);
      link.href = `${watch}&t=${seconds}s`;
      link.target = '_blank';
      link.rel = 'noopener';
    }
    link.append(make('time', '', row.time), make('span', '', row.title));
    item.append(link);
    row.node = item;
    list.append(item);
  }
  const search = make('input', 'ix-search');
  search.type = 'search';
  search.placeholder = '타임라인에서 찾기';
  search.setAttribute('aria-label', '타임라인에서 찾기');
  const count = make('p', 'ix-status');
  count.setAttribute('role', 'status');
  const groups = ['전체', ...new Set(rows.map(row => row.group))];
  let current = 0;
  const apply = () => {
    const query = search.value.trim().toLowerCase();
    let shown = 0;
    for (const row of rows) {
      const match = (current === 0 || row.group === groups[current]) && row.title.toLowerCase().includes(query);
      row.node.hidden = !match;
      if (match) shown += 1;
    }
    count.textContent = shown ? `${shown}개 항목` : '맞는 항목이 없습니다.';
  };
  search.addEventListener('input', apply);
  const chips = choiceGroup('타임라인 분류', groups, picked => { current = picked; apply(); });
  explorer.append(search, chips, count, list);
  explorer.hidden = false;
  apply();
})();
