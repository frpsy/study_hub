"""Build the public Jekyll edition from the preserved lecture catalog."""
import hashlib
import json
from reader_copy import CASE_COPY, FIGURE_COPY, GUIDES
from build_compact_lectures import figure_html
import re
from html import escape
from pathlib import Path

from build_compact_lectures import block_html
from reading_text import reading_minutes

ROOT = Path(__file__).resolve().parents[1]
EDITION = ROOT / 'edition'
ARTWORK = [path.relative_to(ROOT).as_posix() for path in sorted((ROOT / 'assets/reader').iterdir())]
VERSION = hashlib.sha256(b''.join((ROOT / path).read_bytes() for path in (
    'assets/reader.css', 'assets/reader.js', 'scripts/reader-worker.js',
    'manifest.webmanifest', *ARTWORK,
    'scripts/build_reader.py', 'scripts/reader_copy.py', 'data/reader_book.txt',
    'data/lecture_compact.json', 'lectures.json'
))).hexdigest()[:12]
LESSONS = {
    'mind-muscle-health-20240403': ('마음근력의 기초', '몸이 긴장하는 순간을 알아차리면 감정에 휩쓸리기 전에 상대에게 어떻게 말할지 생각할 여유가 생긴다.'),
    'hw4_kLaHOMg': ('용서', '상대에게 잘못을 묻고 배상을 요구하면서도 내 안에 남은 적대감을 덜어 갈 수 있다.'),
    'ENm40KZM1_g': ('연민', '친구가 힘들 때 건넬 법한 다정한 말을 나 자신에게도 건넬 수 있을 때 자기 연민이 시작된다.'),
    'vNqK0GhTP6s': ('사랑', '사랑은 상대가 어떤 반응을 보이든 그 사람이 건강하고 행복하기를 바라는 마음이다.'),
    'ZCty0wvogDo': ('수용', '이미 일어난 일을 받아들이고 나면 지금 내 힘으로 바꿀 수 있는 일이 무엇인지 보이기 시작한다.'),
    '2VTv6WW8Kn8': ('감사', '감사 일기에는 누구에게 어떤 도움을 받았는지, 그 도움이 자신에게 어떤 의미였는지를 기록한다.'),
    'kLizfh-5vuE': ('존중', '존중은 자신과 타인의 구체적인 강점을 알아보고 그 가치를 인정하는 연습에서 자란다.'),
}


def apply_book(records):
    manuscript = (ROOT / 'data/reader_book.txt').read_text()
    for chapter in manuscript.split('# ')[1:]:
        key, body = chapter.strip().split('\n', 1)
        for section, prose in zip(records[key]['detail'], body.split('\n\n'), strict=True):
            section['p'] = prose.splitlines()
            section.pop('highlight', None)
        for position, section in enumerate(records[key]['detail'], 1):
            section['h'] = GUIDES[key][3][position - 1]
            if 'figure' in section:
                title, labels, items = FIGURE_COPY[key][position]
                figure = section['figure']
                figure.update(title=title, **labels)
                for item, (label, text) in zip(figure['items'], items, strict=True):
                    item.update(l=label, t=text)
            if 'case' in section:
                section['case'] = CASE_COPY[key][position]
        records[key]['intro'] = [{'kind': 'points', 'h': '핵심 요약', 'items': GUIDES[key][-1]}]


def timeline(text, video):
    lines = []
    for line in text.splitlines():
        match = re.match(r'^(\d+:\d\d(?::\d\d)?)\s+(.+)', line.strip())
        if match:
            time, label = match.groups()
            seconds = 0
            for part in time.split(':'):
                seconds = seconds * 60 + int(part)
            lines.append(f'<div class="stamp"><a href="{escape(video)}&amp;t={seconds}s">'
                         f'<time>{time}</time><span>{escape(label)}</span></a></div>')
        elif line.strip():
            title = line.strip("■ ")
            if title == '—상세—':
                lines.append('<h3 class="stamp-detail">상세 타임스탬프</h3>')
            else:
                lines.append(f'<h3>{escape(title)}</h3>')
    return ''.join(lines)


def page(title, body, base='', description='김주환의 마음근력 강의'):
    return f"""<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{escape(title)} · 내면의 서재</title>
<meta name="description" content="{escape(description)}">
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#10131a" media="(prefers-color-scheme: dark)">
<link rel="icon" href="{base}assets/reader/book-32.png" sizes="32x32">
<link rel="icon" href="{base}assets/reader/book.svg" type="image/svg+xml" sizes="any">
<link rel="apple-touch-icon" sizes="180x180" href="{base}assets/reader/book-180.png">
<link rel="manifest" href="{base}manifest.webmanifest">
<link rel="preload" href="{base}assets/fonts/pretendard-variable-subset.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{base}assets/reader.css?v={VERSION}">
<script defer src="{base}assets/reader.js?v={VERSION}"></script>
</head>
<body>{body}</body>
</html>"""


def icon(name):
    paths = {
        'prev': 'M15 5l-7 7 7 7',
        'next': 'M9 5l7 7-7 7',
        'list': 'M4 6h2m4 0h10M4 12h2m4 0h10M4 18h2m4 0h10',
        'down': 'M5 9l7 7 7-7',
        'copy': 'M9 11a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2zM15 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2',
        'link': 'M10 13a5 5 0 0 0 7 .3l3-3a5 5 0 0 0-7-7l-1.5 1.5M14 11a5 5 0 0 0-7-.3l-3 3a5 5 0 0 0 7 7l1.5-1.5',
        'external': 'M6 18 18 6M7 6h11v11',
    }
    return f'<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="{paths[name]}"/></svg>'


def cover(position, base=''):
    return f'<img class="cover" alt="" width="619" height="303" src="{base}assets/reader/{position}.webp">'


def navigation(position, compact=False):
    keys = list(LESSONS)

    def neighbor(index, direction):
        if not 0 <= index < len(keys):
            return '<span></span>'
        key = keys[index]
        name = escape(LESSONS[key][0])
        label = '이전 강의' if direction == 'prev' else '다음 강의'
        text = label if compact else name
        return (f'<a rel="{direction}" href="{key}.html" aria-label="{label} {name}">'
                f'{icon(direction)}{text}</a>')

    home = '강의 목록' if compact else '목록'
    return f"""<nav class="{'top' if compact else 'end'}" aria-label="{'상단' if compact else '하단'} 강의 이동">
{neighbor(position - 1, 'prev')}
<a href="../index.html">{icon('list')}{home}</a>
{neighbor(position + 1, 'next')}
</nav>"""


def example(section):
    if 'case' not in section:
        return ''
    title, choices = section['case']
    rows = ''.join(f'<dt>{escape(label)}</dt><dd>{escape(text)}</dd>' for label, text in choices)
    return f'<aside class="example"><h3>{escape(title)}</h3><dl>{rows}</dl></aside>'


def summary_html(points):
    parts = []
    for part, text in zip(('서론', '본론', '결론'), points, strict=True):
        prose = re.sub(r'\d+–\d+분', r'<span class="duration">\g<0></span>', escape(text))
        parts.append(f'<h3>{part}</h3><p>{prose}</p>')
    return ''.join(parts)


def lecture(row, record, position):
    key = row['id']
    name, lead = LESSONS[key]
    _, exercise, _, _, points = GUIDES[key]
    video = row.get('video_url') or 'https://www.youtube.com/watch?v=' + key
    paragraphs = []
    for index, section in enumerate(record['detail'], 1):
        paragraphs.append(f'<h2 id="detail-{index}">{escape(section["h"])}</h2>')
        for number, paragraph in enumerate(section['p'], 1):
            html = block_html(paragraph)
            paragraphs.append(html.replace('<p>', f'<p id="passage-{index}-{number}">', 1))
        if 'figure' in section:
            paragraphs.append(figure_html(section['figure'], index, video))
        paragraphs.append(example(section))
    sources = ''.join(f'<li><a href="{escape(s["url"])}">{escape(s["label"])}</a></li>'
                      for s in record['sources'])
    body = f"""{navigation(position, compact=True)}
<main class="story">
<article>
<header>
<div class="byline">김주환의 마음근력　·　제{position + 1}강　·　읽기 {reading_minutes(record)}분</div>
<h1>{escape(name)}</h1>
<p class="deck">{escape(lead)}</p>
{cover(position, '../')}
</header>
<section id="lecture-detail">{''.join(paragraphs)}</section>
<aside id="practice"><h2>오늘의 연습</h2><p>{escape(exercise)}</p></aside>
</article>
{navigation(position)}
<section class="notes">
<details id="lecture-overview"><summary id="overview">핵심 요약{icon('down')}</summary>
<div class="synopsis">{summary_html(points)}</div></details>
<details id="lecture-comment"><summary id="timeline">원본 영상과 타임스탬프{icon('down')}</summary>
<a id="lecture-sessions" href="{escape(video)}">{escape(row['title'])}{icon('external')}</a>
<template id="copy-controls">
<button type="button" class="copy-all">{icon('copy')}</button>
<button type="button" class="copy-link">{icon('link')}</button>
<dialog aria-labelledby="manual-copy"><form method="dialog">
<p id="manual-copy">자동 복사가 제한되어 있어요. 아래 내용을 선택해 복사해 주세요.</p>
<textarea readonly aria-label="복사할 내용" rows="6"></textarea>
<button>닫기</button></form></dialog>
</template>
<div class="stamps">{timeline(record['timeline'], video)}</div>
</details>
<div class="copy-status" role="status"></div>
<details id="lecture-sources"><summary>출처{icon('down')}</summary><ul>{sources}</ul></details>
</section>
</main>"""
    return page(name, body, '../', lead)


def pages():
    rows = {row['id']: row for row in json.loads((ROOT / 'lectures.json').read_text())}
    records = json.loads((ROOT / 'data/lecture_compact.json').read_text())
    apply_book(records)
    links = []
    for position, (key, (name, lead)) in enumerate(LESSONS.items()):
        path = f'lectures/{key}.html'
        record = records[key]
        description = lead if position == 0 else GUIDES[key][0]
        links.append(f"""<li><a href="{path}">
{cover(position)}
<div class="caption"><small>제{position + 1}강 · {reading_minutes(record)}분</small>
<h2>{escape(name)}</h2><p>{escape(description)}</p></div>{icon('next')}</a></li>""")
        yield path, lecture(rows[key], record, position)
    yield 'index.html', page('마음근력', f"""
<main class="front">
<header class="masthead"><img src="assets/reader/book.svg" alt="" width="32" height="32">내면의 서재</header>
<div class="section-line"><h1>김주환의 마음근력</h1><span>전 {len(links)}강</span></div>
<nav aria-label="강의 목록"><ol>{''.join(links)}</ol></nav>
</main>""")
    yield '404.html', page('강의 안내', '<main class="story"><h1>내면의 서재</h1><a href="/study_hub/">강의 목록으로 →</a></main>', '/study_hub/')
    worker = (ROOT / 'scripts/reader-worker.js').read_text().replace('VERSION', VERSION)
    worker = worker.replace('/*ARTWORK*/', json.dumps(ARTWORK))
    yield 'sw.js', worker.replace('/*LECTURES*/', json.dumps([f'lectures/{key}.html' for key in LESSONS]))


def files():
    for path, content in pages():
        yield EDITION / Path(path).name, f'---\npermalink: /{path}\nlayout: null\n---\n' + content


if __name__ == '__main__':
    for target, text in files():
        target.write_text(text)
