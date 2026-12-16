"""Build the public Jekyll edition from the preserved lecture catalog."""
import hashlib
import json
from reader_copy import CASE_COPY, FIGURE_COPY, GUIDES
from build_compact_lectures import figure_html
import re
from html import escape
from pathlib import Path

from build_compact_lectures import block_html, case_html, point_html
from reading_text import reading_minutes

ROOT = Path(__file__).resolve().parents[1]
EDITION = ROOT / 'edition'
VERSION = hashlib.sha256(b''.join((ROOT / path).read_bytes() for path in (
    'assets/reader.css', 'assets/reader.js', 'assets/reader-hills.svg',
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


HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.6C10 19 3 14.1 3 8.9A5 5 0 0 1 12 5.8 5 5 0 0 1 21 8.9C21 14.1 14 19 12 20.6Z"/></svg>'
COPY = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="3.5"/><path d="M15.5 5V4.8A2.8 2.8 0 0 0 12.7 2H5.8A3.8 3.8 0 0 0 2 5.8v6.9A2.8 2.8 0 0 0 4.8 15.5H5"/></svg>'


def apply_book(records):
    manuscript = (ROOT / 'data/reader_book.txt').read_text()
    for chapter in manuscript.split('# ')[1:]:
        key, body = chapter.strip().split('\n', 1)
        for section, prose in zip(records[key]['detail'], body.split('\n\n'), strict=True):
            section['p'] = prose.splitlines()
            section.pop('highlight', None)
        for position, section in enumerate(records[key]['detail'], 1):
            if 'figure' in section:
                title, labels, items = FIGURE_COPY[key][position]
                figure = section['figure']
                figure.update(title=title, **labels)
                for item, (label, text) in zip(figure['items'], items, strict=True):
                    item.update(l=label, t=text)
            if 'case' in section:
                section['case'] = CASE_COPY[key][position]
        records[key]['intro'] = [{'kind': 'points', 'h': '핵심 요약', 'items': GUIDES[key][-1]}]


def navigation(base, rows):
    icons = {
        'home': ('홈', 'M3 10 12 3l9 7v10H15v-7H9v7H3Z'),
        'lessons': ('강의', 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14'),
        'search': ('검색', 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6'),
        'likes': ('좋아요', ''),
        'settings': ('설정', 'M4 7h3m5 0h8M4 17h8m5 0h3M12 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M17 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0'),
    }
    controls = []
    for action, (label, path) in icons.items():
        icon = HEART if not path else f'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="{path}"/></svg>'
        controls.append(f'<button data-panel="{action}" aria-label="{label}">{icon}{label}</button>')
    lessons = []
    for key, (name, lead) in LESSONS.items():
        question, _, _, titles, _ = GUIDES[key]
        url = f'{base}lectures/{key}.html'
        parts = ''.join(f'<a hidden href="{url}#detail-{i}">{escape(title)}</a>'
                        for i, title in enumerate(titles, 1))
        lessons.append(f'<li data-lesson="{key}" data-terms="{escape(lead + " " + rows[key]["title"])}"><a href="{url}"><strong>{name}</strong> · {escape(question)}</a>{parts}</li>')
    return f"""
<div class="dock" role="navigation" aria-label="하단 메뉴">{''.join(controls)}</div>
<dialog id="panel" aria-labelledby="panel-title">
<div class="panel-header"><div class="tools"><h2 id="panel-title"></h2><small id="found" role="status"></small><button id="dismiss" aria-label="닫기"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
<input hidden type="search" id="find" enterkeyhint="search" aria-label="강의와 본문 검색" placeholder="제목, 소제목, 본문 검색">
</div>
<ol id="chapters" hidden></ol>
<div id="preferences" hidden>
<fieldset><legend>본문 글자 크기</legend><div class="sizes">
<button data-size="small">작게</button><button data-size="normal">보통</button><button data-size="large">크게</button>
</div></fieldset>
<label>상단 바 표시<input type="checkbox" role="switch" id="show-header"></label>
<label>하단 메뉴 표시<input type="checkbox" role="switch" id="show-dock"></label>
</div>
<ul id="results">{''.join(lessons)}</ul>
<p id="no-results" role="status" hidden></p>
</dialog>"""


def page(rows, title, body, base='', description='김주환의 마음근력 강의'):
    progress = '<div id="progress" aria-hidden="true"></div>' if base == '../' else ''
    action = ('<button id="contents" aria-haspopup="dialog"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11"/></svg>목차</button>'
              if progress else '<a class="browse" href="#library">강의 목록 ↓</a>' if not base else '')
    return f"""<!doctype html>
<html lang="ko"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{escape(title)} · 내면의 서재</title>
<meta name="description" content="{escape(description)}">
<link rel="icon" type="image/svg+xml" href="{base}assets/reader-leaf.svg">
<link rel="manifest" href="{base}manifest.webmanifest">
<noscript><style>.dock, [data-save], #contents, #copy-times, .filters, #count {{ display:none!important }}</style></noscript>
<script>try {{ document.documentElement.dataset.size = localStorage.getItem('reader-size') || 'normal'; for (const bar of ['header', 'dock']) {{
  document.documentElement.classList.toggle('hide-' + bar, localStorage.getItem('reader-hide-' + bar) === 'true');
}} }} catch {{}}</script>
<link rel="preload" href="{base}assets/fonts/pretendard-variable-subset.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{base}assets/reader.css?v={VERSION}">
<script defer src="{base}assets/reader.js?v={VERSION}"></script></head>
<body><div class="reading-edge"><header tabindex="-1"><a href="{base}index.html">내면의 서재</a>{action}</header>{progress}</div>
<main>{body}</main>
{navigation(base, rows)}
<button id="back-top" aria-label="맨 위로 가기" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11.5 12 4.5 19 11.5M12 5v15"/></svg></button></body></html>"""


def timeline(text, video):
    lines = []
    for line in text.splitlines():
        match = re.match(r'^(\d+:\d\d(?::\d\d)?)\s+(.+)', line.strip())
        if match:
            time, label = match.groups()
            seconds = 0
            for part in time.split(':'):
                seconds = seconds * 60 + int(part)
            lines.append(f'<a href="{escape(video)}&amp;t={seconds}s"><time>{time}</time>{escape(label)}</a>')
        elif line.strip():
            lines.append(f'<h3>{escape(line.strip("■ "))}</h3>')
    return ''.join(lines)


def lecture(rows, row, record):
    key = row['id']
    name, lead = LESSONS[key]
    title = escape(row['title'])
    video = row.get('video_url') or 'https://www.youtube.com/watch?v=' + key
    question, exercise, target, titles, points = GUIDES[key]
    summary = ''.join(point_html(item) for item in points)
    toc, paragraphs = [], []
    for index, section in enumerate(record['detail'], 1):
        heading = escape(titles[index - 1])
        toc.append(f'<li><a href="#detail-{index}">{heading}</a></li>')
        paragraphs.append(f'<h3 id="detail-{index}">{heading}</h3>')
        for number, paragraph in enumerate(section['p'], 1):
            if isinstance(paragraph, dict) and 'image' in paragraph:
                continue
            html = block_html(paragraph, section.get('highlight'))
            paragraphs.append(html.replace('<p>', f'<p id="passage-{index}-{number}">', 1))
        if section.get('figure'):
            paragraphs.append(figure_html(section['figure'], index, video))
        paragraphs.append(case_html(section))
    sources = ''.join(f'<li><a href="{escape(s["url"])}">{escape(s["label"])}</a></li>'
                      for s in record['sources'])
    order = list(LESSONS)
    position = order.index(key)
    neighbors = ''.join(f'<a href="{order[i]}.html">{label} · {LESSONS[order[i]][0]}</a>'
                        for i, label in [(position-1, '이전'), (position+1, '다음')] if 0 <= i < len(order))
    body = f"""<div class="tools"><a href="../index.html">‹ 강의 목록</a><button data-save="{key}" aria-label="좋아요" aria-pressed="false">{HEART}</button></div>
<div class="chapter c{position}"><i aria-hidden="true"></i><div><small>{position+1:02} / {len(order):02}　 김주환 · 읽기 {reading_minutes(record)}분</small><h1>{name}</h1></div></div>
<h2 class="question">{question}</h2><p class="lead">{lead}</p>
<a class="video" href="{escape(video)}">▶ 원본 영상 보기 <span>{title}</span></a>
<div class="jump"><a href="#lecture-overview">요약</a><a href="#lecture-detail">본문</a><a href="#practice">실천</a><a href="#lecture-comment">영상 구간</a></div>
<section id="lecture-overview"><h2 id="overview">핵심 요약</h2><ul>{summary}</ul></section>
<section id="lecture-detail"><h2>상세 요약</h2>
<details id="outline"><summary>목차</summary><ol>{''.join(toc)}</ol></details>{''.join(paragraphs)}</section>
<aside id="practice"><strong>오늘의 연습</strong><p>{exercise}</p><a href="#detail-{target}">관련 내용 다시 읽기 ↑</a></aside>
<section id="lecture-comment"><span id="lecture-sessions"></span>
<button id="copy-times" aria-label="유튜브 댓글용 타임스탬프 복사" title="타임스탬프 복사">{COPY}</button>
<div id="copy-status" role="status"></div><textarea hidden readonly aria-label="복사할 타임스탬프"></textarea><details class="times" id="timeline">
<summary>타임스탬프</summary>{timeline(record['timeline'], video)}</details></section>
<details id="lecture-sources"><summary>출처</summary><ul>{sources}</ul></details>
<footer>{neighbors}</footer><a href="../index.html">강의 목록으로</a><a class="top" href="#outline">목차 ↑</a>"""
    return page(rows, row['title'], body, '../', lead)


def pages():
    rows = {row['id']: row for row in json.loads((ROOT / 'lectures.json').read_text())}
    records = json.loads((ROOT / 'data/lecture_compact.json').read_text())
    apply_book(records)
    index = {key: [section['p'] for section in records[key]['detail']] for key in LESSONS}
    yield 'reader-index.json', json.dumps(index, ensure_ascii=False, indent=1)
    links = []
    for key, (name, lead) in LESSONS.items():
        row = rows[key]
        path = f'lectures/{key}.html'
        position = len(links)
        question, _, _, titles, _ = GUIDES[key]
        links.append(f'<article class="c{position}" data-key="{key}" data-terms="{escape(row["title"] + " " + lead + " " + " ".join(titles))}">'
                     f'<a href="{path}"><i aria-hidden="true"></i><div><strong>{name}</strong>'
                     f'<span>{question}</span><small>{position+1:02}　·　읽기 {reading_minutes(records[key])}분</small></div></a>'
                     f'<button data-save="{key}" aria-label="{name} 좋아요" aria-pressed="false">{HEART}</button></article>')
        yield path, lecture(rows, row, records[key])
    def track(keys):
        return '<div class="track">' + '<b aria-hidden="true">→</b>'.join(
            f'<a href="lectures/{key}.html">{LESSONS[key][0]}</a>' for key in keys) + '</div>'
    keys = list(LESSONS)
    yield 'index.html', page(rows, '마음근력', f"""
<section class="cover"><small>김주환의 내면소통 강의</small><h1>마음근력</h1>
<p>자신을 돌보고 타인과 관계를 맺는 여섯 가지 훈련</p>
<a href="lectures/{keys[0]}.html">기초부터 읽기 →</a></section>
<div class="continue"><a id="resume" hidden>
<div><small>이어 읽기 · <b></b></small><strong></strong></div>
<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>
</a><button id="clear-resume" aria-label="이어 읽기 삭제">×</button></div>
<section id="library"><div class="tools"><h2>강의 목록 <small id="count" role="status"></small></h2>
<details class="map"><summary>추천 순서</summary><div><strong>사랑과 존중에 이르는 두 갈래</strong>
{track(keys[1:4])}{track(keys[4:])}</div></details></div>
<div class="tools filters"><input id="query" enterkeyhint="search" type="search" aria-label="강의 검색" placeholder="제목, 소제목, 본문 검색">
<button id="saved" aria-label="좋아요한 강의만 보기" aria-pressed="false">{HEART} 좋아요</button></div>
<div class="undo" hidden><span role="status"></span><button>되돌리기</button></div>
<p id="empty" role="status" hidden>조건에 맞는 강의가 없습니다. <button id="reset">전체 보기</button></p>
<nav aria-label="강의 목록">{''.join(links)}</nav></section>""")
    yield '404.html', page(rows, '강의 안내', '<h1>강의 페이지 안내</h1><a href="/study_hub/">마음근력 강의 보기</a>', '/study_hub/')
    yield 'sw.js', (ROOT / 'scripts/reader-worker.js').read_text().replace('VERSION', VERSION).replace(
        '/*LECTURES*/', json.dumps([f'lectures/{key}.html' for key in LESSONS]))


def files():
    for path, content in pages():
        yield EDITION / Path(path).name, f'---\npermalink: /{path}\nlayout: null\n---\n' + content


if __name__ == '__main__':
    for target, text in files():
        target.write_text(text)
