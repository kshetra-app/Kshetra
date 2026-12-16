"""Validate and extract ECI 2024 House of the People detailed results for comparison only."""
import hashlib, json, pathlib, re, sys, urllib.request
import pymupdf

url = 'https://www.eci.gov.in/eci-backend/public/all_files/GE-2024-statistical-report/33-Constituency-Wise-Detailed-Result.pdf'

def extract(doc,year=2024):
    results=[]
    seat=None
    state=None
    for pg in doc:
        words=pg.get_text('words')
        group=[]
        def process():
            if not group or not seat:
                return
            numbers=[w[4] for w in group if 280<w[0]<445 and w[4].isdigit()]
            numbers=numbers[:3] if year==2019 else numbers[-3:]
            if len(numbers)!=3 or int(numbers[0])+int(numbers[1])!=int(numbers[2]):
                return
            votes=int(numbers[2])
            if group[0][4]=='TOTAL':
                rows=seat['rows']
                if not rows or sum(r['votes'] for r in rows)!=votes or [r['rank'] for r in rows]!=list(range(1,len(rows)+1)):
                    return
                candidates=sorted([r for r in rows if r['party']!='NOTA'],key=lambda r:-r['votes'])
                if len(candidates)<3 or (len(candidates)>3 and candidates[2]['votes']==candidates[3]['votes']):
                    return
                results.append({**seat,'total':votes,'rows':candidates[:3]})
            else:
                tokens=[w[4] for w in group]
                if 'NOTA' in tokens or 'Nota' in tokens:
                    name=party='NOTA'
                    age=None
                else:
                    pos=next((i for i,t in enumerate(tokens) if t in ('Male','Female','Third') and i+3<len(tokens) and tokens[i+1].isdigit()),None)
                    if not pos:
                        return
                    age=int(tokens[pos+1])
                    party=tokens[pos+3]
                    name=' '.join(tokens[1:pos])
                seat['rows'].append(dict(rank=int(tokens[0]),name=name,party=party,age=age,votes=votes))
        for w in words:
            x,y,_,_,t=w[:5]
            if y>=795:
                continue
            if t=='Constituency:':
                process()
                group=[]
                line=' '.join(a[4] for a in words if abs(a[1]-y)<2)
                m=re.search(r'Constituency:\s*(\d+)\s*\.\s*(.*?)\s*\(\s*Total Electors',line)
                if m and int(m[1])==1:
                    state=' '.join(a[4] for a in words if y-34<a[1]<y-5)
                seat=dict(state=state,no=int(m[1]),name=m[2],page=pg.number+1,rows=[]) if m else None
            elif (x<60 and t.isdigit()) or (t=='TOTAL' and 165<x<260):
                process()
                group=[w]
            elif group:
                group.append(w)
        process()
    return results

if __name__=='__main__':
    folder=pathlib.Path(sys.argv[1])
    path=folder/'LS-2024.pdf'
    if not path.exists():
        with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=60) as r:
            path.write_bytes(r.read())
    with pymupdf.open(path) as doc:
        rows=extract(doc)
    surat=url.rsplit('/',1)[0]+'/2A-Constituency-Data-Summery-Report-For-pc-Surat.pdf'
    with urllib.request.urlopen(urllib.request.Request(surat,headers={'User-Agent':'Mozilla/5.0'}),timeout=60) as response:
        data=response.read()
    with pymupdf.open(stream=data,filetype='pdf') as summary:
        text=' '.join(summary[0].get_text(sort=True).split())
        if not all(t in text for t in ['GUJARAT','SURAT','24','BHARATIYA JANATA MUKESHKUMAR WINNER (UNOPPOSED ELECTION) - PARTY CHANDRAKAANT DALAL']):
            raise ValueError('Review Surat summary')
    if len(rows)!=542 or any(r['state']=='Gujarat' and r['no']==24 for r in rows):
        raise ValueError('Review national seat coverage')
    (folder/'Surat-2024.pdf').write_bytes(data)
    rows.append(dict(state='Gujarat',no=24,name='Surat',page=1,total=None,unopposed=True,url=surat,
                     sha256=hashlib.sha256(data).hexdigest(),rows=[dict(name='Mukeshkumar Chandrakaant Dalal',party='BJP',votes=None)]))
    print(len(rows))
    path.with_suffix('.json').write_text(json.dumps(dict(url=url,sha256=hashlib.sha256(path.read_bytes()).hexdigest())))
    path.with_suffix('.rows').write_text(json.dumps(rows))
