import unittest,json,sys,re,html,warnings
from pathlib import Path
R=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(R/'scripts'))
from build_compact_lectures import build
from validate_site import validate
from quote_check import load_transcript,quote_problems,stamp_seconds,transcript_path

def detail_texts(block):
 """Yield every sentence group of a detail block: paragraphs and labelled-list items."""
 for item in block['p']:
  if isinstance(item,str):yield item
  elif 'image' in item:continue
  else:
   assert item['list'],block['h']
   for point in item['list']:
    assert re.match(r'^[가-힣A-Za-z0-9].*[가-힣A-Za-z0-9]$|^[가-힣A-Za-z0-9]$',point['l']),point['l']
    yield point['t']
def intro_texts(record):
 """Every visible sentence of an intro: block headings, points, practice cells and quotes, step headings and bodies."""
 for block in record.get('intro',[]):
  yield block['h']
  for item in block['items']:
   if block['kind']=='points':
    yield from ((item,) if isinstance(item,str) else (item['l'],item['t']))
   elif block['kind']=='practice':
    yield from (item[k] for k in ('when','do','check','quote') if k in item)
   else:
    yield item['h'];yield from item['b']
STAMP=r'^(\d+:[0-5]\d|\d+:[0-5]\d:[0-5]\d)$'   # 분·초는 59 이하
class CompactCourseChecks(unittest.TestCase):
 def test_detailed_summaries_highlight_three_to_five_existing_passages(self):
  records=json.loads((R/'data/lecture_compact.json').read_text(encoding='utf-8'))
  for vid,record in records.items():
   expected=[section['highlight'] for section in record['detail'] if 'highlight' in section]
   with self.subTest(lecture=vid):
    self.assertIn(len(expected),range(3,6))
    source=(R/'lectures'/f'{vid}.html').read_text(encoding='utf-8')
    self.assertEqual([html.unescape(t) for t in re.findall(r'<mark class="detail-highlight">(.*?)</mark>',source)],expected)
 def test_timeline_text_is_preserved_and_copy_has_single_target(self):
  records=json.loads((R/'data/lecture_compact.json').read_text())
  for vid,record in records.items():
   source=(R/'lectures'/f'{vid}.html').read_text()
   self.assertTrue(record.get('timeline','').strip(),vid)
   text=re.search(r'<pre id="comment"[^>]*><code>(.*?)</code></pre>',source,re.S).group(1)
   self.assertEqual(html.unescape(text),record['timeline'])
   self.assertEqual(source.count('id="comment"'),1)
   self.assertEqual(source.count('data-copy-target="comment"'),1)
   self.assertIn('<details class="timeline-box">',source)
   self.assertIn('<span class="timeline-preview">'+html.escape("\n".join(record["timeline"].splitlines()[:4]))+'</span>',source)
   # 본문 이미지는 대표 이미지(figure.lecture-hero) 한 장과 상세 요약 안 이미지(figure.detail-figure, 최대 3장)만 허용한다.
   main_html=source[source.index('<main id="main"'):]
   hero=main_html.count('<figure class="lecture-hero"><img ');inline=main_html.count('<figure class="detail-figure"><img ')
   self.assertEqual(main_html.count('<img '),hero+inline)
   self.assertLessEqual(hero,1);self.assertLessEqual(inline,3)
 def test_all_lectures_have_timestamps_and_existing_detail_policy(self):
  rows=json.loads((R/'lectures.json').read_text());records=json.loads((R/'data/lecture_compact.json').read_text())
  for row in rows:
   vid=row['id'];record=records[vid];source=(R/'lectures'/f'{vid}.html').read_text()
   self.assertEqual(source.count('id="lecture-comment"'),1,vid)
   self.assertIn('<a href="#lecture-comment">타임스탬프</a>',source,vid)
   if row.get('creator')=='김주환':
    self.assertEqual('detail' in record,'id="lecture-detail"' in source,vid)
    for block in record.get('detail',[]):
     self.assertTrue(block['h'] and block['p'],vid)
     for text in detail_texts(block):self.assertRegex(text,r'[.)]$',vid+': '+text[:30])
   else:
    self.assertIn('id="lecture-detail"',source,vid);self.assertGreaterEqual(len(record['detail']),5,vid)
    self.assertGreaterEqual(len(record['sources']),3,vid)
    for block in record['detail']:
     self.assertTrue(block['h'] and block['p'],vid)
     for text in detail_texts(block):self.assertRegex(text,r'[.)]$',vid+': '+text[:30])
 def test_kim_lectures_do_not_use_instructor_subject_phrasing(self):
  rows={r['id']:r for r in json.loads((R/'lectures.json').read_text(encoding='utf-8'))}
  for name,path in (('mini_courses','data/mini_courses.json'),('lecture_compact','data/lecture_compact.json')):
   for vid,item in json.loads((R/path).read_text(encoding='utf-8')).items():
    if rows.get(vid,{}).get('creator')!='김주환':continue
    self.assertNotIn('강사',json.dumps(item,ensure_ascii=False),f'{name}:{vid}')
 def test_course_coverage_and_tiers(self):
  rows=json.loads((R/'lectures.json').read_text());courses=json.loads((R/'data/mini_courses.json').read_text())
  records=json.loads((R/'data/lecture_compact.json').read_text())
  self.assertEqual({r['id'] for r in rows},set(courses))
  for vid,item in courses.items():
   # 핵심 주장의 원본은 intro 하나뿐이다(두 곳에 같은 내용을 두지 않는다).
   self.assertIn('intro',records[vid],vid);self.assertNotIn('three',item,vid)
  self.assertFalse(build(check=True))
  self.assertEqual(validate(R),[])

class EditorNoteChecks(unittest.TestCase):
 """본문에는 강의 내용만 둔다. 한계·보충은 맨 끝 접힌 ‘출처와 편집자 주’ 안의 ‘편집자 주’에만 있다(편집규칙.md 17절)."""
 BANNED=('[보충]','대조하지 않았','확인하지 못했','이 요약에서')
 def test_body_has_no_limits_or_supplement_markers(self):
  records=json.loads((R/'data/lecture_compact.json').read_text())
  minis=json.loads((R/'data/mini_courses.json').read_text())
  for vid,record in records.items():
   self.assertNotIn('note',record,vid)
   body=[minis[vid]['lead'],*intro_texts(record)]
   for block in record.get('detail',[]):body+=[block['h'],*detail_texts(block)]
   for text in body:
    for marker in self.BANNED:self.assertNotIn(marker,text,f'{vid}: {text[:40]}')
 def test_editor_notes_render_as_closed_fold_at_page_end(self):
  records=json.loads((R/'data/lecture_compact.json').read_text())
  for vid,record in records.items():
   source=(R/'lectures'/f'{vid}.html').read_text()
   groups=record.get('editor')
   self.assertTrue(groups,vid)
   for group in groups:self.assertTrue(group['h'] and group['items'],vid)
   self.assertEqual(source.count('id="lecture-editor"'),1,vid)
   self.assertIn('<summary>출처와 편집자 주</summary>',source)
   self.assertNotIn('<summary>편집자 주</summary>',source)                       # 두 접힘을 하나로 합쳤다
   self.assertEqual(source.count('<details class="source-disclosure"'),1,vid)
   self.assertNotIn('<details class="source-disclosure" id="lecture-sources" open',source)
   self.assertIn('<h3>편집자 주</h3>',source)
   self.assertLess(source.index('id="lecture-sources"'),source.index('id="lecture-editor"'),vid)
   self.assertLess(source.index('id="lecture-editor"'),source.index('class="lecture-pager"'),vid)

# 2026-11-22 현재 아직 옛 형식(핵심 세 가지 + 실천 포인트)인 강의. 이 밖의 강의는 모두 intro를 써야 한다. 옮기면 이 목록에서 지워도 된다.
class IntroChecks(unittest.TestCase):
 """도입 섹션: 핵심 세 가지와 실천 포인트를 하나로 합친 구조. 개수와 블록은 강의 내용이 정하고, 강의에 없는 말은 막는다(편집규칙.md 19절)."""
 def intro_lectures(self):
  rows={r['id']:r for r in json.loads((R/'lectures.json').read_text())}
  records=json.loads((R/'data/lecture_compact.json').read_text())
  return [(rows[v],r) for v,r in records.items() if 'intro' in r]
 def test_every_lecture_uses_intro(self):
  records=json.loads((R/'data/lecture_compact.json').read_text())
  for vid,record in records.items():self.assertIn('intro',record,vid+': 모든 강의는 intro를 쓴다(편집규칙 19절)')
 def test_intro_replaces_key_summary_and_practice_sections(self):
  found=self.intro_lectures();self.assertTrue(found)
  for row,record in found:
   vid=row['id'];source=(R/'lectures'/f'{vid}.html').read_text()
   self.assertNotIn('practice',record,vid)
   self.assertEqual(source.count('id="lecture-overview"'),1,vid)
   self.assertIn('<h2>핵심 요약</h2>',source,vid)
   self.assertNotIn('summary-lead',source,vid)
   self.assertNotIn('<h2>실천 포인트</h2>',source,vid)
   self.assertNotIn('핵심 세 가지',source,vid);self.assertNotIn('오늘의 실천 세 가지',source,vid)
   self.assertNotIn('<section id="lecture-practice"',source,vid)
   self.assertEqual(source.count('id="lecture-practice"'),1,vid)   # 옛 #lecture-practice 링크가 이 페이지에 도착하도록 남긴 빈 앵커
   self.assertIn('<a href="#lecture-overview">핵심 요약</a>',source,vid);self.assertNotIn('>실천 포인트</a>',source,vid)
 def test_intro_blocks_follow_the_lecture_content(self):
  for row,record in self.intro_lectures():
   vid=row['id'];kim=row.get('creator')=='김주환';blocks=record['intro']
   self.assertTrue(1<=len(blocks)<=3,vid)
   kinds=[b['kind'] for b in blocks]
   self.assertEqual(len(kinds),len(set(kinds)),vid)               # 같은 종류의 블록을 두 번 쓰지 않는다
   self.assertTrue(set(kinds)<=set(('points','practice','steps')),vid)
   self.assertIn('points',kinds,vid)                              # 강의가 무엇을 말하는지는 항상 있어야 한다
   for block in blocks:
    self.assertTrue(block['h'] and len(block['h'])<=24 and not re.search(r'(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|\d+)\s*가지',block['h']),vid+': '+block['h'])   # 제목에 개수를 못 박지 않는다
    items=block['items'];kind=block['kind']
    if kind=='points':
     self.assertTrue(1<=len(items)<=4,vid)
     for item in items:
      text=item if isinstance(item,str) else item['t']
      if not isinstance(item,str):self.assertTrue(item['l'] and set(item)=={'l','t'},vid)
      self.assertTrue(text.endswith(('다.','요.')) and len(text)<=140,vid+': '+text)   # 하드 한계는 이상치만 막는다
      if len(text)>90 or text.count(',')>1:warnings.warn(vid+': 도입 문장 목표(90자·쉼표 1개) 초과: '+text[:30])
    elif kind=='practice':
     self.assertTrue(1<=len(items)<=3,vid)
     for item in items:
      self.assertTrue(set(item)>={'when','do'},vid)   # 확인(check)은 강연자가 점검 기준을 말했을 때만 둔다
      self.assertTrue(set(item)<={'when','do','check','quote','t','detail_index'},vid)
      self.assertTrue(item['when'] and len(item['when'])<=80 and not item['when'].endswith('.'),vid+': '+item['when'])
      if len(item['when'])>45:warnings.warn(vid+': when 목표(45자) 초과: '+item['when'])
      for key in ('do','check'):
       if key in item:
        self.assertTrue(item[key].endswith(('다.','요.')) and len(item[key])<=140,vid+': '+item[key])
        if len(item[key])>80:warnings.warn(vid+': '+key+' 목표(80자) 초과: '+item[key][:30])
      if kim:
       self.assertRegex(item['t'],STAMP,vid);self.assertNotIn('detail_index',item,vid)
       self.assertTrue(15<=len(item['quote'])<=170,vid+': '+item['quote'])   # 김주환 강의는 강연자의 말을 인용으로 남긴다
      else:
       self.assertNotIn('t',item,vid);self.assertNotIn('quote',item,vid);self.assertIn(item['detail_index'],range(len(record['detail'])),vid)
    else:
     self.assertTrue(2<=len(items)<=7,vid)
     for item in items:
      self.assertTrue(item['h'] and item['b'] and all(isinstance(x,str) and x.strip() for x in item['b']),vid)
      if kim:self.assertRegex(item['t'],STAMP,vid)
      else:self.assertNotIn('t',item,vid);self.assertIn(item['detail_index'],range(len(record['detail'])),vid)
 def test_practice_quotes_are_the_lecturers_words(self):
  """인용의 낱말이 인용 시각 근처의 원본 자막에 같은 순서로 있어야 한다(scripts/quote_check.py). 군더더기·오인식 교정과 띄어쓰기 차이는 허용한다."""
  for row,record in self.intro_lectures():
   if row.get('creator')!='김주환':continue
   path=transcript_path(R,row);self.assertIsNotNone(path,row['id']+': 자막 파일이 없다')
   lines=load_transcript(path)
   for block in record['intro']:
    if block['kind']!='practice':continue
    for item in block['items']:
     if 'quote' not in item:continue
     problems=quote_problems(item['quote'],lines,stamp_seconds(item['t']))
     self.assertEqual(problems,[],f"{row['id']} {item['t']}: {problems}")
 def test_practice_quotes_do_not_repeat_the_lead(self):
  """도입에서 같은 말을 두 번 보이지 않는다: 한 문장(lead)과 12자 이상 겹치는 인용은 쓰지 않는다."""
  norm=lambda x:re.sub(r'[^0-9A-Za-z가-힣]','',x)
  minis=json.loads((R/'data/mini_courses.json').read_text())
  for row,record in self.intro_lectures():
   lead=norm(minis[row['id']]['lead'])
   for block in record['intro']:
    if block['kind']!='practice':continue
    for item in block['items']:
     if 'quote' not in item:continue
     quote=norm(item['quote'])
     overlap=[lead[i:i+12] for i in range(max(0,len(lead)-11)) if lead[i:i+12] in quote]
     self.assertFalse(overlap,f"{row['id']} {item['t']}: 인용이 한 문장과 겹친다 ‘{overlap[:1]}’")
 def test_only_points_render_from_mixed_intro_records(self):
  """기존 원고에 남은 실천과 단계 블록은 화면에 표시하지 않는다."""
  from build_compact_lectures import render
  row={'id':'abcdefghijk','title':'시험 강의','duration':'10분','creator':'김주환','date':'2026-11-22'}
  record={'aliases':[],'sources':[{'label':'원본','url':'https://example.com/'}],'editor':[],'timeline':'■ 핵심 세션\n0:00 시작',
   'intro':[{'kind':'points','h':'핵심','items':['첫째 주장이다.',{'l':'라벨','t':'둘째 주장이다.'}]},
    {'kind':'practice','h':'해볼 일','items':[{'when':'화가 날 때','do':'숨을 고른다.','check':'몸이 풀렸는지 본다.','t':'1:05','quote':'숨을 고르세요'},{'when':'잠들기 전','do':'불을 끈다.','t':'2:10','quote':'불을 끄세요'}]},
    {'kind':'steps','h':'순서','items':[{'h':'1단계','t':'2:00','b':['먼저 한다.']},{'h':'2단계','t':'3:00','b':['다음에 한다.']}]}]}
  html_=render(row,record,{'lead':'“한 문장이다.”'})
  self.assertIn('<li><span class="point-content"><strong class="point-label">라벨</strong>둘째 주장이다.</span></li>',html_)
  self.assertEqual(html_.count('class="summary-tier intro-block'),1)
  for hidden in ('intro-practice','intro-steps','해볼 일','1단계'):
   self.assertNotIn(hidden,html_)
 def test_generator_refuses_data_it_cannot_render(self):
  from build_compact_lectures import render
  row={'id':'abcdefghijk','title':'시험 강의','duration':'10분','creator':'김주환'}
  base={'aliases':[],'sources':[],'editor':[],'timeline':'■ 핵심 세션\n0:00 시작'}
  points={'kind':'points','h':'핵심','items':['주장이다.']}
  mini={'lead':'“한 문장이다.”'}
  bad={'알 수 없는 종류':[points,{'kind':'video','h':'영상','items':[{'h':'x','b':['y.']}]}],
   '같은 종류 두 번':[points,points],'빈 목록':[],
   '해볼 일에 할 일이 빠짐':[points,{'kind':'practice','h':'해볼 일','items':[{'when':'화날 때','check':'몸이 풀렸는지 본다.'}]}],
   'detail_index 범위 밖':[points,{'kind':'steps','h':'순서','items':[{'h':'1','b':['가.'],'detail_index':5}]}]}
  for label,intro in bad.items():
   with self.assertRaises(ValueError,msg=label):render(row,dict(base,intro=intro),mini)
  with self.assertRaises(ValueError):render(row,dict(base,intro=[points],practice={'today':[],'steps':[]}),mini)

