"""Build the public Jekyll edition from the preserved lecture catalog."""
import json
import re
from html import escape
from pathlib import Path

from build_compact_lectures import block_html, case_html, editor_html, point_html
from reading_text import reading_minutes

ROOT = Path(__file__).resolve().parents[1]
EDITION = ROOT / 'edition'
LESSONS = {
    'mind-muscle-health-20240403': ('마음근력의 기초', '감정을 조절하고 건강한 관계를 맺는 힘은 꾸준히 연습하며 기를 수 있어요.'),
    'hw4_kLaHOMg': ('용서', '상대에게 책임을 묻고 배상을 요구하면서도 내 마음속 미움은 내려놓을 수 있어요.'),
    'ENm40KZM1_g': ('연민', '연민은 나와 다른 사람이 겪는 고통을 알아차리고 따뜻하게 돌보는 마음이에요.'),
    'vNqK0GhTP6s': ('사랑', '사랑은 상대의 반응에 관계없이 그 사람이 건강하고 행복하기를 바라는 마음이에요.'),
    'ZCty0wvogDo': ('수용', '이미 일어난 일을 받아들이면 지금 내가 어떻게 대응할지 선택할 수 있어요.'),
    '2VTv6WW8Kn8': ('감사', '감사 일기를 쓸 때는 하루를 돌아보며 누구에게 어떤 일이 고마웠는지 떠올려 보세요.'),
    'kLizfh-5vuE': ('존중', '나와 다른 사람의 장점을 찾아 인정하는 습관을 들이면 존중하는 힘이 자라요.'),
}


def page(title, body, base='', description='김주환의 마음근력 강의'):
    return f"""<!doctype html>
<html lang="ko"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{escape(title)} · 내면의 서재</title>
<meta name="description" content="{escape(description)}">
<link rel="icon" href="{base}assets/icon.svg">
<link rel="manifest" href="{base}manifest.webmanifest">
<link rel="stylesheet" href="{base}assets/reader.css">
<script defer src="{base}assets/reader.js"></script></head>
<body><header><a href="{base}index.html">내면의 서재</a><span>김주환 강의</span></header>
<main>{body}</main></body></html>"""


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


def lecture(row, record):
    key = row['id']
    name, lead = LESSONS[key]
    title = escape(row['title'])
    video = row.get('video_url') or 'https://www.youtube.com/watch?v=' + key
    points = [item for block in record['intro'] if block['kind'] == 'points'
              for item in block['items']]
    summary = ''.join(point_html(item) for item in points[1:])
    toc, paragraphs = [], []
    for index, section in enumerate(record['detail'], 1):
        heading = escape(section['h'])
        if key == 'mind-muscle-health-20240403':
            heading = {2: '몸과 마음, 성취 역량은 어떻게 연결될까요?',
                       3: '강의에서 설명하는 면역 체계의 역할',
                       7: '소통 능력을 기르려면 왜 연습이 필요할까요?'}.get(index, heading)
        toc.append(f'<li><a href="#detail-{index}">{heading}</a></li>')
        paragraphs.append(f'<h3 id="detail-{index}">{heading}</h3>')
        if key == 'mind-muscle-health-20240403' and index in (2, 3):
            paragraphs.append('<small>아래는 강연자의 설명이에요. 관련 연구의 원문은 별도로 검증하지 않았어요.</small>')
        for paragraph in section['p']:
            if isinstance(paragraph, dict) and 'image' in paragraph:
                continue
            paragraphs.append(block_html(paragraph, section.get('highlight')))
        paragraphs.append(case_html(section))
    sources = ''.join(f'<li><a href="{escape(s["url"])}">{escape(s["label"])}</a></li>'
                      for s in record['sources'])
    body = f"""<div id="progress"></div><a href="../index.html">‹ 강의 목록</a>
<h1>{name}</h1><small>{title} · 읽기 {reading_minutes(record)}분</small>
<p class="lead">{lead}</p><a href="{escape(video)}">원본 영상 보기 ↗</a>
<section id="lecture-overview"><h2 id="overview">핵심 요약</h2><ul>{summary}</ul></section>
<section id="lecture-detail"><h2>상세 요약</h2>
<details><summary>목차</summary><ol>{''.join(toc)}</ol></details>{''.join(paragraphs)}</section>
<section id="lecture-comment"><span id="lecture-sessions"></span><details class="times" id="timeline">
<summary>타임스탬프</summary>{timeline(record['timeline'], video)}</details></section>
<details id="lecture-sources"><summary>출처와 편집자 주</summary><ul>{sources}</ul>{editor_html(record.get('editor'))}</details>
<footer><a href="../index.html">강의 목록으로</a></footer>"""
    return page(row['title'], body, '../', lead)


def pages():
    rows = {row['id']: row for row in json.loads((ROOT / 'lectures.json').read_text())}
    records = json.loads((ROOT / 'data/lecture_compact.json').read_text())
    links = []
    for key, (name, lead) in LESSONS.items():
        row = rows[key]
        path = f'lectures/{key}.html'
        links.append(f'<a href="{path}"><strong>{name}</strong><span>{lead}</span></a>')
        yield path, lecture(row, records[key])
    yield 'index.html', page('마음근력', f"""<h1>마음근력</h1>
<a id="resume" hidden></a><nav aria-label="강의 목록">{''.join(links)}</nav>""")
    yield '404.html', page('강의 안내', '<h1>강의가 정리됐어요</h1><a href="/study_hub/">마음근력 강의 보기</a>', '/study_hub/')
    yield 'sw.js', (ROOT / 'scripts/reader-worker.js').read_text().replace(
        '/*LECTURES*/', json.dumps([f'lectures/{key}.html' for key in LESSONS]))


def files():
    for path, content in pages():
        yield EDITION / Path(path).name, f'---\npermalink: /{path}\nlayout: null\n---\n' + content


if __name__ == '__main__':
    for target, text in files():
        target.write_text(text)
