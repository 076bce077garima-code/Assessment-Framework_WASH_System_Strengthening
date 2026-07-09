import json
import re
import openpyxl
from docx import Document

XLSX = '/Users/garima/Documents/Oxfam/Assessment_Framework/Final_documents/Finalv2_Publish_Ready.xlsx'
OLD = '/Users/garima/Documents/Oxfam/Assessment_Framework/Final_documents/Finalv2.xlsx'
DOCX = '/Users/garima/Documents/Oxfam/Assessment_Framework/Final_documents/Assessment_Framework_All_Building_Blocks.docx'
OUT = '/Users/garima/Documents/Oxfam/Assessment_Framework/Final_documents/wash_assessment_website/data.js'

# activity titles from IG_all
wb_old = openpyxl.load_workbook(OLD, data_only=True)
ig = wb_old['IG_all']
ACT = {}
CHAP = {}
cur_chap = None
for r in ig.iter_rows(min_row=2, values_only=True):
    if r[0]:
        cur_chap = str(r[0]).strip()
        m = re.match(r'^(\d+)', cur_chap)
        if m:
            CHAP[m.group(1)] = re.sub(r'^\d+\.\s*', '', cur_chap)
    if r[1] is not None and r[2]:
        ACT[str(r[1]).strip()] = str(r[2]).strip()
print('activities loaded:', len(ACT))

# lead-in paragraphs from docx (paragraph after each BB heading)
doc = Document(DOCX)
paras = doc.paragraphs
intros = {}
for i, p in enumerate(paras):
    m = re.match(r'^Building Block (\d+):', p.text.strip())
    if m and p.style.name.startswith('Heading'):
        for q in paras[i+1:]:
            if q.text.strip():
                intros[int(m.group(1))] = q.text.strip()
                break
print('intros:', sorted(intros))

wb = openpyxl.load_workbook(XLSX, data_only=True)
cons = wb['Consolidated_Framework']
rows = [list(r) for r in cons.iter_rows(min_row=2, values_only=True) if any(r)]

blocks = []
block = None
attr = None
for r in rows:
    if r[0]:
        num = int(str(r[0]).split('.')[0])
        title = re.sub(r'^\d+\.\s*', '', str(r[0]).strip())
        block = {'num': num, 'title': title, 'intro': intros.get(num, ''), 'attributes': []}
        blocks.append(block)
        attr = None
    if r[1]:
        atext = str(r[1]).strip()
        m = re.match(r'^(\d+\.\d+)\s+(.*)$', atext, re.S)
        aid, atitle = (m.group(1), m.group(2)) if m else (f'{block["num"]}.{len(block["attributes"])+1}', atext)
        attr = {'id': aid, 'title': atitle, 'indicators': []}
        block['attributes'].append(attr)
    # consolidated columns: A block, B attribute, C indicator, D activities,
    # E tracking, F proof, G option1, H option2, I option3, J remark
    acts = []
    if r[3]:
        for code in re.split(r'[,;]\s*', str(r[3]).strip()):
            code = code.strip()
            if code:
                acts.append({'code': code, 'title': ACT.get(code, '')})
    ind_id = f'{attr["id"]}.{len(attr["indicators"])+1}'
    attr['indicators'].append({
        'id': ind_id,
        'text': str(r[2]).strip(),
        'activities': acts,
        'tracking': str(r[4]).strip() if r[4] else '',
        'proof': str(r[5]).strip() if r[5] else '',
        'levels': [str(r[6]).strip() if r[6] else '', str(r[7]).strip() if r[7] else '', str(r[8]).strip() if r[8] else ''],
        'note': str(r[9]).strip() if r[9] else '',
    })

total_inds = sum(len(a['indicators']) for b in blocks for a in b['attributes'])
print('blocks:', len(blocks), 'indicators:', total_inds)
missing = [a['code'] for b in blocks for at in b['attributes'] for i in at['indicators'] for a in i['activities'] if not a['title']]
print('activities without titles:', sorted(set(missing)) or 'none')

data = {'blocks': blocks, 'chapters': CHAP}
import os
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w') as f:
    f.write('const WASH_DATA = ')
    json.dump(data, f, indent=1, ensure_ascii=False)
    f.write(';\n')
print('written', OUT)
