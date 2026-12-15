"""data/questions.json 을 고친 뒤 실행하면 questions.js 와 검토용 문제 목록을 다시 만들어요.

사용법: python3 scripts/build_questions.py
"""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'data', 'questions.json')
JS_OUT = os.path.join(ROOT, 'questions.js')
MD_OUT = os.path.join(ROOT, 'docs', '문제목록_검토용.md')

data = json.load(open(SRC, encoding='utf-8'))

ids = set()
for lv in data['levels']:
    for q in lv['questions']:
        assert q['id'] not in ids, '같은 id가 두 번 있어요: ' + q['id']
        ids.add(q['id'])
        assert q['answer'] in q['choices'], '정답이 보기에 없어요: ' + q['id']
        assert len(set(q['choices'])) == len(q['choices']), '보기가 겹쳐요: ' + q['id']
        assert q['sentence'].count('___') == 1, '빈칸(___)은 한 개여야 해요: ' + q['id']
    print(lv['name'], len(lv['questions']), '문항')

with open(JS_OUT, 'w', encoding='utf-8') as f:
    f.write('// 자동 생성 파일: data/questions.json 을 고친 뒤 다시 만들어 주세요.\n')
    f.write('window.QUIZ_DATA = ' + json.dumps(data, ensure_ascii=False, indent=1) + ';\n')

lines = ['# 맞춤법 쑥쑥 퀴즈 문제 목록 (검토용)', '',
         '수준별 30문항, 총 90문항입니다. 각 문항은 **정답 문장**, **오답 보기**, **왜 그럴까?(설명)**, **기억 팁**으로 이루어져 있어요.',
         '고치고 싶은 문항이 있으면 번호(예: 저학년 3번)와 바꿀 내용을 알려 주세요.', '']
for lv in data['levels']:
    lines += ['## %s (%s)' % (lv['name'], lv['grades']), '']
    for i, q in enumerate(lv['questions'], 1):
        wrong = ', '.join(c for c in q['choices'] if c != q['answer'])
        full = q['sentence'].replace('___', '**%s**' % q['answer'])
        lines += ['**%d. [%s]** %s' % (i, q['category'], full),
                  '- 오답 보기: ' + wrong,
                  '- 왜 그럴까?: ' + q['explain'],
                  '- 💡 기억 팁: ' + q['tip'], '']
with open(MD_OUT, 'w', encoding='utf-8') as f:
    f.write('\n'.join(lines))
print('완료: questions.js, docs/문제목록_검토용.md')
