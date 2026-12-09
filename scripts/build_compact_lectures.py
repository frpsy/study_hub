"""Generate lecture pages: an intro (one sentence + content-driven blocks) plus timestamps and an optional detailed summary."""
from pathlib import Path
import html,json,re,sys
from build_library import page,R,first_key_point,ASSET_VERSION
from reading_text import reading_minutes
E=html.escape
def block_html(t, highlight=None):
 """A detail item is a paragraph (str), a labelled list ({"list": [{"l": label, "t": text}, ...]}) or an inline image ({"image": {"src","alt","width","height","caption"}})."""
 if isinstance(t,str):
  text=E(t)
  if highlight and highlight in t:
   before,marked,after=t.partition(highlight)
   text=E(before)+'<mark class="detail-highlight">'+E(marked)+'</mark>'+E(after)
  return '<p>'+text+'</p>'
 if 'image' in t:
  g=t['image'];cap=('<figcaption>'+E(g['caption'])+'</figcaption>') if g.get('caption') else ''
  return f'<figure class="detail-figure"><img src="../{E(g["src"],quote=True)}" width="{int(g["width"])}" height="{int(g["height"])}" alt="{E(g["alt"],quote=True)}" loading="lazy" decoding="async">{cap}</figure>'
 return '<ul class="detail-points" role="list">'+''.join(point_html(i) for i in t['list'])+'</ul>'

FIGURE_KINDS=('pair','tree','ladder','flow','grid','ripple')
FIGURE_MODES=(None,'switch','check','guide')
TONES=('calm','lift','core')
GUIDE_TIME=re.compile(r'^\d{1,2}(?::\d{2}){1,2}$')
def figure_html(figure,index,watch=None):
 """A figure is a static, fully visible diagram: {"kind","title","items":[{"l","t","tone"?}],"note"?,"root"?,"link"?}.
 A guide (mode "guide", kind flow) is a practice walked through one step at a time; each item has "at" (video time) and may have "say" (a line to tell oneself)."""
 kind=figure.get('kind');items=figure.get('items')
 if kind not in FIGURE_KINDS or not figure.get('title') or not items or not all(i.get('l') and i.get('t') and i.get('tone') in (None,)+TONES for i in items):
  raise ValueError(f'detail-{index}: figure needs a known kind, a title and items with l and t')
 if kind=='tree' and not figure.get('root'):raise ValueError(f'detail-{index}: tree figure needs a root')
 if kind=='ripple' and not 2<=len(items)<=4:raise ValueError(f'detail-{index}: ripple figure needs 2 to 4 items, centre first')
 mode=figure.get('mode')
 if mode not in FIGURE_MODES:raise ValueError(f'detail-{index}: figure mode must be switch, check or guide')
 if mode=='guide' and (kind!='flow' or not all(GUIDE_TIME.match(str(i.get('at',''))) for i in items)):
  raise ValueError(f'detail-{index}: a guide is a flow whose every item has an "at" video time')
 mode_attr=f' data-mode="{mode}"' if mode else ''
 if mode=='guide' and watch:mode_attr+=f' data-watch="{E(watch,quote=True)}"'
 if figure.get('bridge'):mode_attr+=f' data-bridge="{E(figure["bridge"],quote=True)}"'
 note=f'<span class="figure-note">{E(figure["note"])}</span>' if figure.get('note') else ''
 root=f'<div class="figure-root">{E(figure["root"])}</div>' if kind=='tree' else ''
 def row(i):
  attrs=(f' class="tone-{i["tone"]}"' if i.get('tone') else '')+(f' data-at="{E(i["at"],quote=True)}"' if mode=='guide' else '')
  say=f'<span class="figure-say">“{E(i["say"])}”</span>' if mode=='guide' and i.get('say') else ''
  return f'<li{attrs}><strong>{E(i["l"])}</strong>{E(i["t"])}{say}</li>'
 rows=''.join(row(i) for i in items)
 link=f'<p class="figure-link">{E(figure["link"])}</p>' if figure.get('link') else ''
 return f'<figure class="lecture-figure figure-{kind}"{mode_attr}><figcaption><span class="figure-title">{E(figure["title"])}</span>{note}</figcaption>{root}<ul class="figure-items" role="list">{rows}</ul>{link}</figure>'

def slider_html(slider,index):
 """A period scale: {"title","unit","max","stages":[{"from","l","t"}]}. Every stage is visible text without JavaScript."""
 stages=slider.get('stages') or [];top=slider.get('max')
 starts=[s.get('from') for s in stages]
 if not slider.get('title') or not slider.get('unit') or not isinstance(top,int) or not stages or starts[0]!=1 or starts!=sorted(set(starts)) or starts[-1]>top or not all(s.get('l') and s.get('t') for s in stages):
  raise ValueError(f'detail-{index}: slider needs title, unit, max and stages starting at 1 in order with l and t')
 rows=''.join(f'<li data-from="{s["from"]}"><strong>{E(s["l"])}</strong><span>{E(s["t"])}</span></li>' for s in stages)
 return f'<div class="lecture-slider" data-max="{top}" data-unit="{E(slider["unit"],quote=True)}"><p class="slider-title">{E(slider["title"])}</p><ul class="slider-stages" role="list">{rows}</ul></div>'

def cells_html(cells,index):
 """A concept picture with states: {"title","note","states":[{"l","t","clear"}]}. Every state is visible text without JavaScript."""
 states=cells.get('states') or []
 if not cells.get('title') or not cells.get('note') or len(states)<2 or not all(s.get('l') and s.get('t') and isinstance(s.get('clear'),bool) for s in states):
  raise ValueError(f'detail-{index}: cells need title, note and at least two states with l, t and clear')
 rows=''.join(f'<li data-clear="{"true" if s["clear"] else "false"}"><strong>{E(s["l"])}</strong>{E(s["t"])}</li>' for s in states)
 return f'<figure class="lecture-figure lecture-cells"><figcaption><span class="figure-title">{E(cells["title"])}</span><span class="figure-note">{E(cells["note"])}</span></figcaption><ul class="cells-states" role="list">{rows}</ul></figure>'

def is_interactive(record):
 return bool(record.get('explore')) or any('slider' in s or 'cells' in s or (s.get('figure') or {}).get('mode') for s in record.get('detail',[]))

def core_sessions(timeline):
 """(time, title) rows under '■ 핵심 세션' in the pasted timeline, up to the next marker."""
 rows=[];inside=False
 for line in timeline.splitlines():
  if line.startswith(('■','—')):
   inside=line.strip()=='■ 핵심 세션';continue
  match=re.match(r'^(\d{1,2}(?::\d{2}){1,2})\s+(.+)$',line.strip())
  if inside and match:rows.append(match.groups())
 return rows
def sessions_html(timeline,youtube_url):
 rows=core_sessions(timeline)
 if not rows:return ''
 watch=youtube_url if youtube_url and 'watch?v=' in youtube_url else None
 def row(time,title):
  seconds=0
  for part in time.split(':'):seconds=seconds*60+int(part)
  inner=f'<span>{E(title)}</span><time>{time}</time>'
  return f'<li><a href="{E(watch,quote=True)}&amp;t={seconds}s" target="_blank" rel="noopener">{inner}</a></li>' if watch else f'<li><span class="session-row">{inner}</span></li>'
 return '<section id="lecture-sessions" class="lecture-section"><h2>핵심 세션</h2><ul class="session-list" role="list">'+''.join(row(*r) for r in rows)+'</ul></section>'

def case_html(section):
 if not section.get('case'):return ''
 question,choices=section['case']
 branches=''.join(f'<details><summary>{E(label)}</summary><p>{E(answer)}</p></details>' for label,answer in choices)
 return f'<aside class="case-branches"><strong>{E(question)}</strong><div>{branches}</div></aside>'

def detail_section_html(section,index,watch=None):
 highlight=section.get('highlight')
 paragraphs=section['p']
 if 'highlight' in section and (
  not isinstance(highlight,str) or not highlight.strip()
  or sum(p.count(highlight) for p in paragraphs if isinstance(p,str))!=1
 ):
  raise ValueError(f'detail-{index}: highlight must match exactly once in a paragraph')
 return f'<h3 id="detail-{index}">'+E(section['h'])+'</h3>'+''.join(block_html(p,highlight) for p in paragraphs)+(figure_html(section['figure'],index,watch) if section.get('figure') else '')+(cells_html(section['cells'],index) if section.get('cells') else '')+(slider_html(section['slider'],index) if section.get('slider') else '')+case_html(section)

def editor_html(groups):
 """Limits, supplements and evidence checks live only here, inside the closed sources-and-notes fold at the page end."""
 if not groups:return ''
 return '<div class="editor-notes" id="lecture-editor"><h3>편집자 주</h3>'+''.join('<h4>'+E(g['h'])+'</h4><ul class="editor-list">'+''.join('<li>'+E(t)+'</li>' for t in g['items'])+'</ul>' for g in groups)+'</div>'

def load(name):return json.loads((R/'data'/name).read_text(encoding='utf-8'))
INTRO_KINDS=('points','practice','steps')
def check_intro(vid, record):
 """Refuse data the intro cannot render faithfully. Editorial limits (counts, lengths, quotes) are checked by tests."""
 intro=record['intro']
 if not isinstance(intro,list) or not intro:raise ValueError(f'{vid}: intro must be a non-empty list of blocks')
 if 'practice' in record:raise ValueError(f'{vid}: intro and practice must not be used together')
 kinds=[b.get('kind') for b in intro]
 if len(set(kinds))!=len(kinds) or not set(kinds)<=set(INTRO_KINDS):raise ValueError(f'{vid}: intro kinds must be unique and one of {INTRO_KINDS}: {kinds}')
 for b in intro:
  if not b.get('h') or not b.get('items'):raise ValueError(f'{vid}: every intro block needs a heading and items')
  for item in b['items']:
   if b['kind']=='practice' and not all(item.get(k) for k in ('when','do')):raise ValueError(f'{vid}: practice items need when and do (check is optional)')
   if 'detail_index' in item and not 0<=item['detail_index']<len(record.get('detail',[])):raise ValueError(f'{vid}: detail_index out of range')
def point_html(item):
 """A point is a sentence (str) or a labelled sentence ({"l": label, "t": sentence})."""
 text=E(item) if isinstance(item,str) else '<strong class="point-label">'+E(item['l'])+'</strong>'+E(item['t'])
 return '<li><span class="point-content">'+text+'</span></li>'
def intro_html(record):
 points=''.join(
  '<div class="summary-tier intro-block intro-points"><h3>'+E(block['h'])+'</h3><ul class="summary-list" role="list">'+''.join(point_html(item) for item in block['items'])+'</ul></div>'
  for block in record['intro'] if block['kind']=='points'
 )
 return f'<section id="lecture-overview" class="lecture-section"><span id="overview"></span><h2>핵심 요약</h2>{points}</section>'
def pager(prev,nxt):
 cell=lambda r,cls,label:(f'<a class="pager-link {cls}" href="{E(r["id"],quote=True)}.html"><small>{label}</small><span>{E(r["title"])}</span></a>' if r else '<span class="pager-link is-empty" aria-hidden="true"></span>')
 return f'<nav class="lecture-pager" aria-label="다른 강의">{cell(prev,"is-prev","← 최근 강의")}{cell(nxt,"is-next","지난 강의 →")}</nav>'
def render(row,record,mini,prev=None,nxt=None):
 vid=row['id']; title=E(row['title'])
 # A lecture may be indexed by a stable internal content key before its actual YouTube ID is verified.
 youtube_url=row.get('video_url') or (f'https://www.youtube.com/watch?v={vid}' if len(vid)==11 and all(c.isascii() and (c.isalnum() or c in '-_') for c in vid) else None)
 date_info=(f'<time datetime="{E(row["date"],quote=True)}">{E(row["date"]).replace("-",".")}</time> · ' if row.get("date") else '')
 source_info=(f'<a href="{E(youtube_url,quote=True)}" target="_blank" rel="noopener">원본 영상 ↗</a>' if youtube_url else '<span>원본 영상 주소 확인 중</span>')
 if 'intro' not in record:raise ValueError(f'{vid}: every lecture needs an intro (편집규칙 19절)')
 if 'three' in mini:raise ValueError(f'{vid}: three is gone; the intro holds the key points')
 check_intro(vid,record)
 aliases=set(record['aliases'])-{'lecture-overview','overview','lecture-comment','timeline','lecture-detail','lecture-sources'}
 # Old links to #lecture-practice keep landing on the page now that practice lives inside the intro.
 aliases|={'lecture-practice'}
 old=''.join(f'<span id="{E(a)}" class="legacy-anchor" aria-hidden="true"></span>' for a in sorted(aliases))
 editor=editor_html(record.get('editor'))
 if not record.get('timeline', '').strip():
  raise ValueError(f'{vid}: every lecture needs a timeline')
 detailed='detail' in record
 second='';actions=[]
 if detailed:
  actions.append('<a class="btn secondary" href="#lecture-detail">상세 요약으로 이동</a>')
  blocks=''.join(detail_section_html(section,index,youtube_url if youtube_url and 'watch?v=' in youtube_url else None) for index,section in enumerate(record['detail'],1))
  # In-section outline: the question headings double as a map of the summary.
  outline=''.join(f'<li><a href="#detail-{i+1}">'+E(b['h'])+'</a></li>' for i,b in enumerate(record['detail']))
  second+=f'<section id="lecture-detail" class="lecture-section"><h2>상세 요약</h2><details class="detail-outline"><summary>{"이 강의의 소제목" if record.get("voice")=="hapnida" else "이 강의에서 다루는 질문"} {len(record["detail"])}개<span class="outline-open-label">펼치기</span><span class="outline-close-label">접기</span></summary><nav class="detail-toc" aria-label="상세 요약 소제목"><ol>{outline}</ol></nav></details><div class="detail-body" data-question="{E(record.get('reading_question',''),quote=True)}">{blocks}</div></section>'
 timeline_text=E(record['timeline'])
 watch=f' data-watch="{E(youtube_url,quote=True)}"' if youtube_url and 'watch?v=' in youtube_url else ''
 explorer=f'<div class="timeline-explorer" data-timeline-explorer{watch} hidden></div>' if record.get('explore') else ''
 preview=E('\n'.join(record['timeline'].splitlines()[:4]))
 actions.append('<a class="btn secondary" href="#lecture-comment">타임스탬프로 이동</a>')
 second+=f'<section id="lecture-comment" class="lecture-section"><span id="timeline"></span><h2>타임스탬프</h2><div class="actions"><button id="copy" data-copy-target="comment" type="button">타임스탬프 복사</button></div><span id="status" role="status" aria-live="polite"></span>{explorer}<details class="timeline-box"><summary><span class="timeline-preview">{preview}</span><span class="timeline-open-label">전체 타임스탬프 보기</span><span class="timeline-close-label">타임스탬프 접기</span></summary><pre id="comment" tabindex="0"><code>{timeline_text}</code></pre></details></section>'
 action=''.join(actions)
 sources=''.join(f'<li><a href="{E(s["url"],quote=True)}" target="_blank" rel="noopener">{E(s["label"])}</a></li>' for s in record['sources'])
 sections=[('lecture-overview','핵심 요약')]+([('lecture-detail','상세 요약')] if detailed else [])+[('lecture-comment','타임스탬프')]+[('lecture-sources','출처')]
 section_nav='<nav class="reading-nav" aria-label="이 강의 목차">'+''.join(f'<a href="#{target}">{label}</a>' for target,label in sections)+'</nav>'
 overview_html=intro_html(record)+sessions_html(record['timeline'],youtube_url)
 body=f'''<div class="site-shell"><nav class="breadcrumb" aria-label="현재 위치"><a href="../index.html">강의 목록</a><span aria-hidden="true">/</span><span>{title}</span></nav><main id="main" class="compact-lecture" data-layout="compact" data-video-id="{E(vid,quote=True)}"><header class="summary-head"><h1>{title}</h1><div class="detail-meta-row"><p class="meta"><span class="reading-estimate" title="공백 제외 분당 500자를 기준으로 계산한 예상 시간">예상 읽기 시간 {reading_minutes(record)}분</span> · {date_info}원본 {E(row['duration'])} · {E(row.get("creator","출처 미기재"))} · {source_info}</p><button type="button" class="detail-read" data-library-toggle="read" aria-pressed="false" hidden><span class="read-mark" aria-hidden="true"></span><span data-read-label>읽음 표시</span></button></div><div class="actions">{action}</div></header>{old}{overview_html}{second}<details class="source-disclosure" id="lecture-sources"><summary>출처와 편집자 주</summary><div class="notes-block"><h3>원본과 참고 자료</h3><ul>{sources}</ul></div>{editor}</details>{pager(prev,nxt)}</main></div>'''
 body=body.replace('<div class="actions">'+action+'</div>','')
 img=row.get('image')
 hero=''
 if img:
  hero=f'<figure class="lecture-hero"><img src="../{E(img["src"],quote=True)}" width="{int(img["width"])}" height="{int(img["height"])}" alt="{E(img["alt"],quote=True)}" decoding="async" fetchpriority="high"></figure>'
 body=body.replace('</header>'+old,'</header>'+hero+section_nav+old)
 # 상호작용을 쓰는 강의만 스크립트를 불러온다.
 if is_interactive(record):body+=f'<script src="../assets/lecture-interactive.js?v={ASSET_VERSION}" defer></script>'
 return page(row['title'],body,base='../',description=first_key_point(record),path=f'lectures/{vid}.html')
def build(check=False):
 records=load('lecture_compact.json');minis=load('mini_courses.json');issues=[]
 rows=json.loads((R/'lectures.json').read_text(encoding='utf-8'))
 for i,row in enumerate(rows):
  vid=row['id'];content=render(row,records[vid],minis[vid],rows[i-1] if i else None,rows[i+1] if i+1<len(rows) else None)
  p=R/'lectures'/f'{vid}.html'
  if check:
   if not p.exists() or p.read_text(encoding='utf-8')!=content:issues.append(str(p.relative_to(R)))
  else:p.parent.mkdir(exist_ok=True);p.write_text(content,encoding='utf-8')
 if check:print('FAIL: '+', '.join(issues) if issues else 'PASS: lecture pages match source')
 return bool(issues)
if __name__=='__main__':sys.exit(build('--check' in sys.argv))
