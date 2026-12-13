import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from build_compact_lectures import cells_html,core_sessions,figure_html,is_interactive,sessions_html,slider_html

TIMELINE='■ 핵심 세션\n0:11 첫 <세션>\n1:02:03 둘째 세션\n\n—상세—\n■ 1. 주제\n0:11 상세 줄\n'
WATCH='https://www.youtube.com/watch?v=abc'

class FigureTests(unittest.TestCase):
 def test_core_sessions_stop_at_the_next_marker(self):
  self.assertEqual(core_sessions(TIMELINE),[('0:11','첫 <세션>'),('1:02:03','둘째 세션')])
 def test_sessions_link_to_the_moment_and_escape_titles(self):
  html=sessions_html(TIMELINE,WATCH)
  self.assertIn('watch?v=abc&amp;t=11s',html)
  self.assertIn('watch?v=abc&amp;t=3723s',html)
  self.assertIn('첫 &lt;세션&gt;',html)
 def test_sessions_without_a_watch_url_are_plain_rows(self):
  self.assertNotIn('<a ',sessions_html(TIMELINE,None))
  self.assertEqual(sessions_html('',WATCH),'')
 def test_figure_shows_every_item_and_escapes_text(self):
  html=figure_html({'kind':'tree','title':'제목','root':'뿌리','items':[{'l':'가','t':'<b>','tone':'calm'},{'l':'나','t':'둘'}]},1)
  self.assertIn('figure-tree',html)
  self.assertIn('class="tone-calm"',html)
  self.assertIn('&lt;b&gt;',html)
  self.assertNotIn('hidden',html)
 def test_figure_rejects_broken_data(self):
  item=[{'l':'가','t':'나'}]
  for broken in ({'kind':'pie','title':'t','items':item},{'kind':'tree','title':'t','items':item},
                 {'kind':'pair','title':'t','items':[]},{'kind':'pair','title':'t','items':[{'l':'가','t':'나','tone':'red'}]}):
   with self.assertRaises(ValueError):figure_html(broken,1)

 def test_figure_mode_is_optional_and_checked(self):
  figure={'kind':'pair','title':'t','items':[{'l':'가','t':'나'}]}
  self.assertNotIn('data-mode',figure_html(figure,1))
  self.assertIn('data-mode="switch"',figure_html(dict(figure,mode='switch'),1))
  with self.assertRaises(ValueError):figure_html(dict(figure,mode='tabs'),1)
 def test_ripple_needs_two_to_four_rings(self):
  ring=lambda n:[{'l':str(i),'t':'설명'} for i in range(n)]
  self.assertIn('figure-ripple',figure_html({'kind':'ripple','title':'t','items':ring(3)},1))
  for n in (1,5):
   with self.assertRaises(ValueError):figure_html({'kind':'ripple','title':'t','items':ring(n)},1)
 def test_guide_steps_carry_a_video_time_and_an_optional_line(self):
  steps=[{'l':'하나','t':'설명','at':'50:04','say':'○○는 <힘들구나>.'},{'l':'둘','t':'설명','at':'1:00:37'}]
  html=figure_html({'kind':'flow','title':'t','mode':'guide','items':steps},7,WATCH)
  self.assertIn('data-mode="guide"',html);self.assertIn('data-at="1:00:37"',html)
  self.assertIn('data-watch="https://www.youtube.com/watch?v=abc"',html)
  self.assertIn('○○는 &lt;힘들구나&gt;.',html);self.assertNotIn('hidden',html)
  self.assertTrue(is_interactive({'detail':[{'figure':{'mode':'guide'}}]}))
  for broken in ([dict(steps[0],at='오십 분')],[{'l':'하나','t':'설명'}]):
   with self.assertRaises(ValueError):figure_html({'kind':'flow','title':'t','mode':'guide','items':broken},7)
  with self.assertRaises(ValueError):figure_html({'kind':'pair','title':'t','mode':'guide','items':steps},7)
 def test_cells_show_every_state_as_text(self):
  states=[{'l':'강할 때','t':'없앤다.','clear':True},{'l':'약할 때','t':'남는다.','clear':False}]
  html=cells_html({'title':'면역','note':'개념 그림이다.','states':states},2)
  self.assertIn('없앤다.',html);self.assertIn('남는다.',html);self.assertTrue(is_interactive({'detail':[{'cells':{}}]}))
  with self.assertRaises(ValueError):cells_html({'title':'면역','note':'','states':states},2)

 def test_slider_lists_every_stage_and_rejects_gaps_in_order(self):
  stages=[{'from':1,'l':'가','t':'<하나>'},{'from':8,'l':'나','t':'둘'}]
  html=slider_html({'title':'기간','unit':'주','max':12,'stages':stages},1)
  self.assertIn('&lt;하나&gt;',html);self.assertIn('data-from="8"',html);self.assertNotIn('hidden',html)
  for broken in (stages[1:],stages[::-1],[]):
   with self.assertRaises(ValueError):slider_html({'title':'기간','unit':'주','max':12,'stages':broken},1)
 def test_only_lectures_that_opt_in_load_the_script(self):
  self.assertFalse(is_interactive({'detail':[{'h':'x','p':[],'figure':{'kind':'pair'}}]}))
  self.assertFalse(is_interactive({'explore':True,'detail':[]}))
  self.assertTrue(is_interactive({'detail':[{'slider':{}}]}))

if __name__=='__main__':unittest.main()
