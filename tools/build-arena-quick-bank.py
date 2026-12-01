"""Build short arena vocabulary/Kanji rows from the current arena and JFT snapshot.

Run from repository root. No database writes. Existing Minna vocabulary and N5
Kanji keep their source IDs; N4 Kanji comes from the exported, edited JFT sets.
"""
import collections
import json
import re
import unicodedata
from pathlib import Path

root = Path(__file__).resolve().parents[1]
game = root / 'arena-v8/game.js'
text = game.read_text()
match = re.search(r'const BANK=(\[.*?\]);', text, re.S)
old = json.loads(match[1])
source = json.loads((root / 'arena-v8/jft-kanji-source.json').read_text())
norm = lambda s: unicodedata.normalize('NFKC', s).strip().lower()

base = [q for q in old if q['group'] == 'vocabulary' or
        (q['group'] == 'kanji' and q['level'] == 'N5')]
for q in base:
    # Explanatory Vietnamese asides are unnecessary in a timed word question.
    if q['group'] == 'vocabulary' and q['question'].startswith('Chọn từ tiếng Nhật:'):
        q['question'] = re.sub(r'\s*\([^()]*\)', '', q['question']).strip()
    if q['group'] == 'vocabulary':
        q['options'] = [re.sub(r'\s*\([^()]*\)', '', v).strip() if len(v)>64 else v for v in q['options']]

words = collections.OrderedDict()
skipped = []
for s in source['sets']:
    for q in s['questions']:
        word = re.sub(r'^Chọn cách đọc đúng(?: cho (?:từ sau|chữ|mẫu|động từ|danh từ|tính từ|cụm|từ)| của)\s*:?\s*', '', q['prompt']).rstrip('.。').strip()
        if not re.search(r'[\u3400-\u9fff々]', word) or word in ('申し', '客様'):
            skipped.append({'id':q['id'], 'word':word, 'reason':'not a complete standalone Kanji word'})
            continue
        accepted = q.get('accepted', [])
        if not accepted or any(type(i) is not int or not 0 <= i < len(q['options']) for i in accepted):
            skipped.append({'id':q['id'], 'word':word, 'reason':'no verified answer'})
            continue
        item = words.setdefault(norm(word), {'word':word, 'readings':[], 'wrong':[], 'ids':[], 'sets':[]})
        item['ids'].append(q['id'])
        item['sets'].append(s['id'])
        item['readings'] += [q['options'][i].strip() for i in accepted]
        item['wrong'] += [v.strip() for i,v in enumerate(q['options']) if i not in accepted]

# Exclude alternative valid readings from the *distractors*. The first verified
# source reading stays the answer; no additional valid reading is offered as wrong.
alternatives = {
    '明日':['あした','あす','みょうにち'], '昨日':['きのう','さくじつ'],
    '今日':['きょう','こんにち'], '毎年':['まいとし','まいねん'],
    '今年':['ことし','こんねん'], '去年':['きょねん','こぞ'],
    '一日':['いちにち','ついたち'], '二人':['ふたり','ににん'],
    '大人':['おとな','だいにん'], '開く':['あく','ひらく'],
    '空':['そら','から','くう'], '生':['なま','せい','しょう','き'],
    '～方':['ほう','かた'], '〜方':['ほう','かた']
}
context = {'空':'bầu trời', '生':'chưa nấu chín', '～方':'phía, hướng', '〜方':'phía, hướng'}
pool = list(dict.fromkeys(r for item in words.values() for r in item['readings']))
added = []
for index,item in enumerate(words.values()):
    word = item['word']
    answer = item['readings'][0]
    valid = {norm(r) for r in item['readings'] + alternatives.get(word, [])}
    choices = [answer]
    seen = {norm(answer)}
    # Retain original wrong choices where possible, replacing duplicate/valid ones.
    for candidate in item['wrong'] + pool:
        key = norm(candidate)
        if not key or key in seen or key in valid:
            continue
        choices.append(candidate)
        seen.add(key)
        if len(choices) == 4:
            break
    if len(choices) != 4:
        raise ValueError('Not enough unambiguous choices: '+word)
    map_index = 3 + min(2, index * 3 // len(words))
    prompt = 'Cách đọc「'+word+'」'
    if word in context:
        prompt += ' · '+context[word]
    added.append({'id':'ARENA-JFT-'+item['ids'][0], 'level':'N4', 'lesson':None,
        'map':map_index, 'group':'kanji', 'question':prompt, 'options':choices, 'correct':0,
        'source':'jft-kanji', 'source_label':'Kanji JFT A2 · Nhóm '+str(map_index-2),
        'source_ids':list(dict.fromkeys(item['ids'])), 'source_sets':list(dict.fromkeys(item['sets']))})

rows = base + added
assert len({q['id'] for q in rows}) == len(rows)
for q in rows:
    assert q['group'] in ('vocabulary','kanji')
    assert len(q['options']) == len(set(map(norm,q['options']))) == 4
    assert 0 <= q['correct'] < 4
    assert len(q['question']) <= 80 and all(len(v) <= 64 for v in q['options']), q['id']
encoded = json.dumps(rows,ensure_ascii=False,separators=(',',':'))
game.write_text(text[:match.start(1)]+encoded+text[match.end(1):])
ranges = [('N5',1,8),('N5',9,16),('N5',17,25),('N4',26,33),('N4',34,41),('N4',42,50)]
stats = []
for i,(level,lo,hi) in enumerate(ranges):
    selected = [q for q in rows if q['level']==level and
                (q.get('map')==i if 'map' in q else lo <= q['lesson'] <= hi)]
    counts = dict(collections.Counter(q['group'] for q in selected))
    assert counts.get('kanji',0) >= 15 and counts.get('vocabulary',0) >= 15
    stats.append({'map':i,'level':level,'vocabulary_minna':[lo,hi],**counts,'total':len(selected)})
report = {'version':'2026.12.01-quick-bank-1','total':len(rows),
    'grammar':0,'jft_imported':len(added),'skipped_jft':skipped,'maps':stats}
(root/'arena-v8/question-bank-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(report,ensure_ascii=False,indent=2))
