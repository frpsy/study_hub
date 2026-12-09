import json,re,unittest
from pathlib import Path

R=Path(__file__).resolve().parents[1]
# 문장 끝이 '다'인데 '니다'가 아니면 평서문이다. 따옴표 안의 남의 말은 보지 않는다.
PLAIN=re.compile(r'(?<!니)다(?=[.!](\s|$))')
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
        converted={i:r for i,r in records.items() if r.get('voice')=='hapnida'}
        self.assertIn('mind-muscle-health-20240403',converted)
        for vid,record in converted.items():
            for text in [*strings(record),minis[vid]['lead']]:
                with self.subTest(lecture=vid,text=text[:40]):
                    self.assertNotRegex(QUOTED.sub('',text),PLAIN)

    def test_every_voice_value_is_known(self):
        records=json.loads((R/'data/lecture_compact.json').read_text(encoding='utf-8'))
        self.assertLessEqual({r.get('voice') for r in records.values()},{None,'hapnida'})

if __name__=='__main__':unittest.main()
