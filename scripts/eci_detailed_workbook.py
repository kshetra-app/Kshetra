"""Validate ECI detailed results against the corresponding PDF and extract the podium.
Usage: python scripts/eci_detailed_workbook.py CACHE. Requires openpyxl and pymupdf.
Reports stay in the audit cache. Never infer an election from another year's number.
"""
import hashlib, json, pathlib, re, sys, urllib.request
import openpyxl
from eci_extract_results import parse

reports = 'AS-2026 KL-2026 WB-2026 TN-2026 PY-2026 MP-2023 RJ-2023 CG-2023 MZ-2023'.split()

def norm(text):
    return re.sub(r'[^A-Z0-9]', '', str(text).upper())

def extract(folder, report):
    path = folder / (report + '.pdf')
    meta = json.loads(path.with_suffix('.json').read_text())
    link = meta['url'].removesuffix('.pdf') + '.xlsx'
    if not link.startswith('https://www.eci.gov.in/eci-backend/public/'):
        raise ValueError(link)
    workbook = path.with_suffix('.xlsx')
    if not workbook.exists():
        with urllib.request.urlopen(urllib.request.Request(link, headers={'User-Agent':'Mozilla/5.0'}),timeout=60) as response:
            workbook.write_bytes(response.read())
    pdf = {seat['no']:seat for seat in parse(path)}
    book = openpyxl.load_workbook(workbook, read_only=True, data_only=True)
    records = {}
    candidates = []
    for r in book.active.values:
        if len(r)<12: continue
        if r[6]=='TOTAL:':
            if not candidates or r[9]+r[10]!=r[11] or sum(c['votes'] for c in candidates)!=r[11]:
                raise ValueError((report,no,'turnout'))
            if no in records: raise ValueError((report,no,'duplicate'))
            top = sorted([c for c in candidates if c['party']!='NOTA'],key=lambda c:-c['votes'])
            tied=len(top)>3 and top[2]['votes']==top[3]['votes']
            if tied and (report,no)!=('MP-2023',162):raise ValueError((report,no,'unexpected tie'))
            seat = dict(no=no,name=name,total=r[11],nota=sum(c['votes'] for c in candidates if c['party']=='NOTA'),rows=top[:4 if tied else 3])
            if any(abs(c['share'] - 100*c['votes']/seat['total']) > .00501 for c in seat['rows']):
                raise ValueError((report,no,'vote share'))
            match = pdf.get(no)
            # Manually checked page 67. The PDF wraps Dhruv Narayan Singh's name.
            if (report=='MP-2023' and no==153 and
                meta['sha256']=='12d76298ad092f9ee4be323c1493cdeb3f6617dce0392188a8a8a4a89e4d3b93'):
                match=dict(total=151626,page=67,rows=[
                    dict(name='Arif Masood',party='INC',age=51,votes=82371),
                    dict(name='Dhruv Narayan Singh',party='BJP',age=64,votes=66480),
                    dict(name='Udham Singh',party='BSP',age=47,votes=560),
                ])
            # Page 70 has a shared third place. Both entries must survive import.
            if tied and meta['sha256']=='12d76298ad092f9ee4be323c1493cdeb3f6617dce0392188a8a8a4a89e4d3b93':
                match=dict(total=194347,page=70,rows=[
                    dict(name='Amar Singh Yadav',party='BJP',age=48,votes=104032),
                    dict(name='Bapu Singh Tanwar',party='INC',age=49,votes=81493),
                    dict(name='Advocate Inder-singh-verma',party='BSP',age=48,votes=1944),
                    dict(name='Satish Kumar Bhartiya',party='ASPKR',age=32,votes=1944),
                ])
            if match and match['total']==seat['total'] and len(match['rows'])==len(seat['rows']) and all(
                a['votes']==b['votes'] and a.get('age')==b.get('age') and norm(a['party'])==norm(b['party'])
                and norm(a['name'])==norm(b['name']) for a,b in zip(match['rows'],seat['rows'])
            ):
                seat['page']=match['page']
            else:
                seat['page']=None
            records[no]=seat
            candidates=[]
        elif isinstance(r[1],int):
            if candidates and (r[1]!=no or r[2]!=raw_name):raise ValueError((report,no,'seat'))
            no,raw_name=r[1:3]
            name=re.sub(r'\s*\((?:SC|ST|GEN)\)\s*$','',raw_name).strip()
            index,person=str(r[3]).strip().split(maxsplit=1)
            if int(index)!=len(candidates)+1 or r[9]+r[10]!=r[11]:raise ValueError((report,no,'candidate'))
            if not r[7]:raise ValueError((report,no,'identity'))
            candidates.append(dict(rank=int(index),name=' '.join(person.split()),party=r[7],age=r[5] if r[5] and 25<=int(r[5])<=110 else None,votes=r[11],share=r[12]))
    book.close()
    if candidates or not records:raise ValueError((report,'incomplete'))
    return list(records.values()),dict(url=link,sha256=hashlib.sha256(workbook.read_bytes()).hexdigest())

if __name__=='__main__':
    folder=pathlib.Path(sys.argv[1])
    for report in reports:
        rows,meta=extract(folder,report)
        if '--verify-archive' in sys.argv:
            code,year=report.split('-')
            archive=json.loads(pathlib.Path(f'data/historical/podiums/{code.lower()}-podium.json').read_bytes())
            expected=set(range(1,{'AS':126,'KL':140,'WB':294,'TN':234,'PY':30,'MP':230,'RJ':200,'CG':90,'MZ':40}[code]+1))
            if {s['no'] for s in rows}!=expected:raise ValueError((report,'coverage'))
            source=json.loads((folder/(report+'.json')).read_bytes())['url'].replace('/public//','/public/')
            for s in rows:
                item,=[x for x in archive[str(s['no'])] if x['year']==int(year) and x.get('electionType')!='BYPOLL']
                if not s['page'] or item['resultSourceUrl']!=source+'#page='+str(s['page']) or (
                    item['historicalConstituencyName'],item['historicalConstituencyNumber'],item['totalValidVotes'],item['notaVotes']
                )!=(s['name'],s['no'],s['total'],s['nota']):raise ValueError((report,s['no'],'seat'))
                people=[item[k] for k in ('winner','firstRunnerUp','secondRunnerUp') if item.get(k)]+item.get('jointThird',[])
                if [(r['name'],r['party'],r['age'],r['votes'],r['voteShare']) for r in people]!=[
                    (r['name'],r['party'],r['age'],r['votes'],r['share']) for r in s['rows']
                ]:raise ValueError((report,s['no'],'candidate'))
        print(report,len(rows),[r['no'] for r in rows if not r['page']][:12],flush=True)
        (folder/(report+'.workbook')).write_text(json.dumps(dict(rows=rows,**meta)))
