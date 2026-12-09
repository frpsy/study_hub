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
  // 움직임은 덤이다. '움직임 줄이기'를 켠 기기에서는 아무것도 움직이지 않는다.
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const playing = new Set();
  const animate = (node, frames, options) => {
    if (reduced.matches || !node.animate) return;
    const motion = node.animate(frames, {fill: 'backwards', easing: 'cubic-bezier(.2,.8,.2,1)', ...options});
    playing.add(motion);
    motion.onfinish = () => playing.delete(motion);
  };
  // 재생 중에 '움직임 줄이기'를 켜면 남은 움직임도 바로 멈춘다.
  reduced.addEventListener?.('change', () => {
    if (!reduced.matches) return;
    playing.forEach(motion => motion.cancel());
    playing.clear();
  });
  const rise = (node, delay = 0) => animate(node, [{opacity: 0, transform: 'translateY(14px)'}, {opacity: 1, transform: 'none'}], {duration: 460, delay});
  const pop = (node, delay = 0) => animate(node, [{opacity: 0, transform: 'scale(.6)'}, {opacity: 1, transform: 'scale(1)'}], {duration: 420, delay});
  // 처음 화면에 들어올 때 한 번 등장시키고, 보이는 동안에만 흐름(is-live)을 움직인다.
  const entrances = new Map();
  const watcher = 'IntersectionObserver' in window ? new IntersectionObserver(entries => entries.forEach(entry => {
    entry.target.classList.toggle('is-live', entry.isIntersecting);
    if (!entry.isIntersecting) return;
    entrances.get(entry.target)?.();
    entrances.delete(entry.target);
  }), {threshold: .15}) : null;
  const onView = (node, enter) => {
    if (!watcher) { node.classList.add('is-live'); return; }
    if (enter) entrances.set(node, enter);
    watcher.observe(node);
  };

  // 장식 그림(SVG). 뜻은 아래 글 목록이 모두 전하므로 보조 기술에는 숨기고, 누르기는 단추의 덤이다.
  const svg = (tag, attributes = {}, text) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const toneOf = item => [...item.classList].find(name => name.startsWith('tone-')) || 'tone-core';
  const artNode = (item, x, y, radius) => {
    const group = svg('g', {class: `art-node ${toneOf(item)}`});
    const body = svg('g', {class: 'art-body'});
    const words = item.querySelector('strong').textContent.split(' ');
    const lines = words.length > 1 ? [words[0], words.slice(1).join(' ')] : words;
    body.append(svg('circle', {cx: x, cy: y, r: radius}),
      ...lines.map((line, i) => svg('text', {x, y: y + 6 + (i - (lines.length - 1) / 2) * 22, class: i ? 'art-sub' : 'art-name'}, line)));
    group.append(body);
    return group;
  };
  const flow = (d, tone) => svg('path', {d, class: `art-flow ${tone}`});
  const arts = {
    pair(figure, items) {
      if (items.length !== 2) return null;
      const art = svg('svg', {viewBox: '0 0 400 190'});
      const tones = items.map(toneOf);
      const flows = [flow('M135 62 C180 18 220 18 265 62', tones[0]), flow('M265 128 C220 172 180 172 135 128', tones[1])];
      const heads = [svg('polygon', {points: '268,66 253,60 264,49', class: `art-head ${tones[0]}`}), svg('polygon', {points: '132,124 147,130 136,141', class: `art-head ${tones[1]}`})];
      const nodes = [artNode(items[0], 85, 95, 68), artNode(items[1], 315, 95, 68)];
      art.append(...flows, ...heads, ...nodes);
      if (figure.dataset.bridge) art.append(svg('text', {x: 200, y: 100, class: 'art-bridge'}, figure.dataset.bridge));
      return {art, nodes, flows};
    },
    tree(figure, items) {
      const root = figure.querySelector('.figure-root')?.textContent;
      if (items.length !== 3 || !root) return null;
      const art = svg('svg', {viewBox: '0 0 400 200'});
      const places = [66, 200, 334];
      const flows = places.map((x, i) => flow(`M200 46 C200 84 ${x} 68 ${x} 100`, toneOf(items[i])));
      const nodes = places.map((x, i) => artNode(items[i], x, 140, 56));
      const top = svg('g', {class: 'art-root'});
      top.append(svg('rect', {x: 136, y: 8, width: 128, height: 40, rx: 20}), svg('text', {x: 200, y: 34}, root));
      art.append(...flows, top, ...nodes);
      return {art, nodes, flows};
    },
    // 물결: 가운데(첫 항목)에서 바깥으로 번지는 고리. 고리는 겹치지 않는 띠라서 어느 띠를 눌러도 그 항목이다.
    ripple(figure, items) {
      const art = svg('svg', {viewBox: '0 0 400 330'});
      const radius = i => 44 + 106 * i / (items.length - 1);
      const circle = r => `M${200 - r} 165a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
      const nodes = items.map((item, i) => {
        const group = svg('g', {class: `art-node art-ring ${toneOf(item)}`});
        const body = svg('g', {class: 'art-body'});
        const inner = i ? radius(i - 1) : 0;
        body.append(svg('path', {d: circle(radius(i)) + (i ? circle(inner) : ''), 'fill-rule': 'evenodd'}),
          svg('text', {x: 200, y: i ? 171 - (inner + radius(i)) / 2 : 171, class: 'art-name'}, item.querySelector('strong').textContent));
        group.append(body);
        return group;
      });
      const flows = items.map((item, i) => svg('circle', {cx: 200, cy: 165, r: radius(i), class: `art-flow ${toneOf(item)}`}));
      const waves = [1, 2, 3].map(n => svg('circle', {cx: 200, cy: 165, r: 150, class: `art-wave w${n}`}));
      art.append(...nodes, ...waves, ...flows);
      return {art, nodes, flows};
    }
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

  // 도식 전환: '전체'가 기본이고, 고르면 그 항목만 크게 본다. 두 갈래·가지 도식에는 흐르는 그림을 얹는다.
  document.querySelectorAll('.lecture-figure[data-mode="switch"]').forEach(figure => {
    const list = figure.querySelector('.figure-items');
    const items = [...list.children];
    const names = items.map(item => item.querySelector('strong').textContent);
    const title = figure.querySelector('.figure-title').textContent;
    const kind = ['pair', 'tree', 'ladder', 'grid', 'ripple'].find(name => figure.classList.contains(`figure-${name}`));
    const drawn = arts[kind]?.(figure, items);
    const light = picked => {
      drawn?.nodes.forEach((node, i) => node.classList.toggle('is-on', picked === i + 1));
      drawn?.flows.forEach((path, i) => path.classList.toggle('is-on', picked === 0 || picked === i + 1));
    };
    const group = choiceGroup(title, ['전체', ...names], picked => {
      items.forEach((item, index) => { item.hidden = picked !== 0 && index !== picked - 1; });
      list.classList.toggle('is-focused', picked !== 0);
      light(picked);
      items.filter(item => !item.hidden).forEach((item, i) => rise(item, i * 60));
    });
    list.before(group);
    if (drawn) {
      drawn.art.setAttribute('class', 'ix-art');
      drawn.art.setAttribute('aria-hidden', 'true');
      drawn.art.setAttribute('focusable', 'false');
      drawn.nodes.forEach((node, i) => node.addEventListener('click', () => group.children[i + 1].click()));
      group.after(drawn.art);
      figure.classList.add('has-art');
      light(0);
    }
    onView(figure, () => {
      drawn?.nodes.forEach((node, i) => pop(node.firstChild, 120 + i * 140));
      // 받치는 순서(ladder)는 아래부터 쌓이고, 나란히(grid)는 카드를 뒤집듯 나타난다.
      items.forEach((item, i) => {
        if (kind === 'grid') animate(item, [{opacity: 0, transform: 'perspective(600px) rotateY(-80deg)'}, {opacity: 1, transform: 'none'}], {duration: 520, delay: i * 130});
        else rise(item, (kind === 'ladder' ? items.length - 1 - i : i) * 130 + (drawn ? 300 : 0));
      });
    });
  });

  // 면역 그림: 개념을 보여 주는 점 48개. 서버는 두 상태의 설명을 모두 보여 주고, 여기서는 고른 상태를 그린다.
  document.querySelectorAll('.lecture-cells').forEach(figure => {
    const states = [...figure.querySelectorAll('.cells-states>li')];
    const grid = make('div', 'ix-cells');
    grid.setAttribute('aria-hidden', 'true');
    const odd = [3, 10, 17, 26, 31, 40, 44];
    const dots = Array.from({length: 48}, () => make('i'));
    grid.append(...dots);
    let current = 0;
    const draw = () => {
      states.forEach((state, i) => { state.hidden = i !== current; });
      const cleared = states[current].dataset.clear === 'true';
      odd.forEach((index, i) => {
        dots[index].className = cleared ? 'is-gone' : 'is-odd';
        pop(dots[index], i * 90);
      });
    };
    const names = states.map(state => state.querySelector('strong').textContent);
    const group = choiceGroup(figure.querySelector('.figure-title').textContent, names, picked => { current = picked; draw(); });
    figure.querySelector('.cells-states').before(group, grid);
    draw();
    onView(figure, () => { dots.forEach((dot, i) => pop(dot, (i % 12) * 35 + Math.floor(i / 12) * 60)); });
  });

  // 다 마쳤을 때 잠깐 터지는 불꽃. 장식이라 보조 기술에는 숨긴다.
  const cheer = figure => {
    if (reduced.matches) return;
    const burst = make('span', 'ix-burst');
    burst.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 14; i += 1) {
      const spark = make('i');
      burst.append(spark);
      const angle = (i / 14) * Math.PI * 2;
      animate(spark, [{opacity: 1, transform: 'translate(0,0) scale(1)'}, {opacity: 0, transform: `translate(${Math.cos(angle) * 90}px,${Math.sin(angle) * 56}px) scale(.3)`}], {duration: 900, fill: 'forwards'});
    }
    figure.append(burst);
    setTimeout(() => burst.remove(), 950);
  };
  const seconds = time => time.split(':').reduce((total, part) => total * 60 + Number(part), 0);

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
    const bar = make('progress', 'ix-progress');
    bar.max = boxes.length;
    bar.setAttribute('aria-hidden', 'true');
    const update = () => {
      const done = boxes.filter(box => box.checked).length;
      bar.value = done;
      const all = done === boxes.length;
      figure.classList.toggle('is-complete', all);
      status.textContent = all ? `${done}개 모두 표시했습니다. 편안한 밤 보내세요.` : `${boxes.length}개 중 ${done}개 표시 · 이 표시는 저장하지 않습니다.`;
      if (all) cheer(figure);
    };
    boxes.forEach(box => box.addEventListener('change', update));
    figure.append(bar, status);
    update();
    onView(figure, () => items.forEach((item, i) => rise(item, i * 130)));
  });

  // 안내 실습: 한 단계씩 따라 한다. 서버는 모든 단계를 글로 보여 주고, 이름과 진행은 화면에서만 바뀌며 저장하지 않는다.
  const particle = (name, pair) => {
    const code = name.charCodeAt(name.length - 1) - 0xAC00;
    return pair[code >= 0 && code < 11172 && code % 28 ? 1 : 0];
  };
  document.querySelectorAll('.lecture-figure[data-mode="guide"]').forEach(figure => {
    const list = figure.querySelector('.figure-items');
    const items = [...list.children];
    const says = [...figure.querySelectorAll('.figure-say')];
    says.forEach(say => { say.dataset.line = say.textContent; });
    const field = make('label', 'ix-name');
    const input = make('input');
    input.type = 'text';
    input.autocomplete = 'off';
    input.maxLength = 12;
    input.placeholder = '○○';
    field.append(make('span', '', '나를 부를 이름 (저장하지 않습니다)'), input);
    const start = make('button', 'ix-start', '함께 따라 하기');
    start.type = 'button';
    const top = make('div', 'ix-guide-top');
    // 스스로에게 건넬 말이 없는 안내에는 이름 칸을 두지 않는다.
    if (says.length) top.append(field);
    top.append(start);
    const stage = make('div', 'ix-stage');
    stage.hidden = true;
    const orb = make('div', 'ix-orb');
    orb.setAttribute('aria-hidden', 'true');
    orb.append(make('span', 'ix-orb-in', '들이쉬고'), make('span', 'ix-orb-out', '내쉬고'));
    const count = make('p', 'ix-count');
    const nav = make('div', 'ix-choices ix-guide-nav');
    const [prev, next, stop] = ['이전', '다음', '전체 보기'].map(label => {
      const node = make('button', 'ix-choice', label);
      node.type = 'button';
      return node;
    });
    next.classList.add('ix-next');
    nav.append(prev, next, stop);
    stage.append(orb, count, nav);
    const watch = figure.dataset.watch;
    const video = watch ? make('a', 'ix-video') : null;
    if (video) {
      video.target = '_blank';
      video.rel = 'noopener';
      stage.append(video);
    }
    const status = make('p', 'ix-status');
    status.setAttribute('role', 'status');
    const idle = `${items.length}단계 · ${says.length ? '이름과 ' : ''}진행은 저장하지 않습니다.`;
    status.textContent = idle;
    list.before(top);
    list.after(stage);
    figure.append(status);
    input.addEventListener('input', () => {
      const name = input.value.trim();
      says.forEach(say => {
        say.textContent = name ? say.dataset.line.replace(/○○([는은야아])?/g, (all, tail) => name + (tail ? particle(name, '는은'.includes(tail) ? '는은' : '야아') : '')) : say.dataset.line;
      });
    });
    let at = 0;
    const show = index => {
      at = index;
      items.forEach((item, i) => { item.hidden = i !== index; });
      const item = items[index];
      count.textContent = `${index + 1} / ${items.length}`;
      prev.disabled = index === 0;
      next.textContent = index === items.length - 1 ? '마치기' : '다음';
      if (video) {
        video.href = `${watch}&t=${seconds(item.dataset.at)}s`;
        video.textContent = `영상에서 이 대목 보기 · ${item.dataset.at}`;
      }
      status.textContent = `${index + 1}단계: ${item.querySelector('strong').textContent}`;
      rise(item);
    };
    const end = done => {
      figure.classList.remove('is-guiding');
      stage.hidden = true;
      start.hidden = false;
      items.forEach(item => { item.hidden = false; });
      start.textContent = done ? '다시 하기' : '함께 따라 하기';
      status.textContent = done ? `${items.length}단계를 모두 마쳤습니다. 내 아픔을 가장 잘 돌볼 수 있는 사람은 나입니다.` : idle;
      if (done) cheer(figure);
      start.focus();
    };
    start.addEventListener('click', () => {
      figure.classList.add('is-guiding');
      stage.hidden = false;
      start.hidden = true;
      show(0);
      next.focus();
    });
    prev.addEventListener('click', () => show(at - 1));
    next.addEventListener('click', () => (at === items.length - 1 ? end(true) : show(at + 1)));
    stop.addEventListener('click', () => end(false));
    onView(figure, () => items.forEach((item, i) => rise(item, i * 130)));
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
    const blocks = make('div', 'ix-weeks');
    blocks.setAttribute('aria-hidden', 'true');
    const cells = Array.from({length: max}, () => make('i'));
    blocks.append(...cells);
    let shown = null;
    const update = () => {
      const now = Number(range.value);
      cells.forEach((cell, i) => cell.classList.toggle('is-on', i < now));
      const current = stages.filter(stage => Number(stage.dataset.from) <= now).pop();
      stages.forEach(stage => { stage.hidden = stage !== current; });
      if (shown && shown !== current) rise(current);
      shown = current;
      label.textContent = `${now}${unit}째`;
      range.setAttribute('aria-valuetext', `${now}${unit}째. ${current.querySelector('span').textContent}`);
    };
    range.addEventListener('input', update);
    slider.querySelector('.slider-stages').before(label, range, blocks);
    update();
    onView(slider, () => cells.forEach((cell, i) => pop(cell, i * 60)));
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
      link.href = `${watch}&t=${seconds(row.time)}s`;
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
