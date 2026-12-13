import json,re,unittest
from pathlib import Path

R=Path(__file__).resolve().parents[1]
# 해요체(haeyo)로 바꾼 강의는 문장이 '다'로 끝나지 않는다(합니다·평서문 모두). 따옴표 안의 남의 말은 보지 않는다.
# 2026-12: 사용자가 사이트 전체를 친근하고 이해하기 쉬운 말투로 바꿔 달라고 해서 합니다체(hapnida)에서 해요체로 옮겼다.
PLAIN=re.compile(r'(?<!니)다(?=[.!](\s|$))')
FORMAL=re.compile(r'니다(?=[.!?](\s|$))')
QUOTED=re.compile(r'“[^”]*”|‘[^’]*’')
# say: 안내 실습에서 나에게 건네는 말(화면에서 따옴표로 감싼다). 인용이라 말투 검사에서 뺀다.
SKIP={'timeline','quote','url','sources','aliases','say'}

def strings(node):
    if isinstance(node,str):yield node
    elif isinstance(node,dict):
        for key,value in node.items():
            if key not in SKIP:yield from strings(value)
    elif isinstance(node,list):
        for value in node:yield from strings(value)

class Voice(unittest.TestCase):
    def test_converted_lectures_keep_one_voice(self):
        records=json.loads((R/'data/lecture_compact.json').read_text(encoding='utf-8'))
        minis=json.loads((R/'data/mini_courses.json').read_text(encoding='utf-8'))
        converted={i:r for i,r in records.items() if r.get('voice')=='haeyo'}
        self.assertIn('mind-muscle-health-20240403',converted)
        for vid,record in converted.items():
            for text in [*strings(record),minis[vid]['lead']]:
                with self.subTest(lecture=vid,text=text[:40]):
                    bare=QUOTED.sub('',text)
                    self.assertNotRegex(bare,PLAIN)
                    self.assertNotRegex(bare,FORMAL)

    def test_every_voice_value_is_known(self):
        records=json.loads((R/'data/lecture_compact.json').read_text(encoding='utf-8'))
        self.assertLessEqual({r.get('voice') for r in records.values()},{None,'hapnida','haeyo'})

if __name__=='__main__':unittest.main()
