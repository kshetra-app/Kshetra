"""Download and reconcile 2009, 2014 and 2019 parliamentary detailed tables."""
import hashlib, json, pathlib, re, sys, urllib.request
import pymupdf
from eci_lok_sabha_2024 import extract

def read_tables(doc,year):
    results=[]
    seat=None
    state=None
    for pg in doc:
        words=pg.get_text('words')
        anchors=[w for w in words if w[4] in ('CONSTITUENCY','TOTAL:') and w[0]<300 or (w[4].isdigit() and 20<w[0]<41 and int(w[4])<200)]
        anchors.sort(key=lambda w:w[1])
        for i,w in enumerate(anchors):
            y=w[1]
            line=sorted([a for a in words if abs(a[1]-y)<4])
            if w[4]=='CONSTITUENCY':
                no=next((int(a[4]) for a in line if 95<a[0]<117 and a[4].isdigit()),None)
                if no==1:
                    state=' '.join(a[4] for a in words if y-30<a[1]<y-5 and a[0]<210)
                    if state in ('','NAME') and pg.number:
                        # State heading can be orphaned at the bottom of the preceding page.
                        label=doc[pg.number-1].get_text(sort=True).strip().splitlines()[-1].strip()
                        if label not in ('Kerala','Rajasthan','Haryana'):raise ValueError((year,pg.number,label))
                        state=label
                name=' '.join(a[4] for a in line if 119<=a[0]<225 and a[4]!='.')
                seat=dict(state=state,no=no,name=name,page=pg.number+1,rows=[])
                continue
            if not seat:continue
            rows=seat['rows']
            nums=[int(a[4]) for a in line if 310<a[0]<470 and a[4].isdigit()]
            if len(nums)!=3 or sum(nums[:2])!=nums[2]:
                seat=None
                continue
            if w[4]=='TOTAL:':
                if seat['state'] and seat['no'] and sum(r['votes'] for r in rows)==nums[2] and (
                    sorted(r['rank'] for r in rows)==list(range(1,len(rows)+1)) or
                    (year==2014 and seat['name'] in ('Akola','Chennai South','Chennai central','Kheri','Dhaurahra')
                     and len({r['rank'] for r in rows})==len(rows) and all(r['votes']>0 for r in rows))
                ):
                    rows=sorted([r for r in rows if r['party']!='NOTA'],key=lambda r:-r['votes'])
                    if len(rows)>=2 and (len(rows)<=3 or rows[2]['votes']>rows[3]['votes']):
                        results.append({**seat,'total':nums[2],'rows':rows[:3]})
                seat=None
                continue
            stop=anchors[i+1][1]-4 if i+1<len(anchors) else y+24
            name=' '.join(a[4] for a in words if y-4<=a[1]<stop and 41<a[0]<(140 if year==2014 else 180))
            party=''.join(a[4] for a in line if (230<a[0]<268 if year==2014 else 270<a[0]<310))
            age=next((int(a[4]) for a in line if a[4].isdigit() and 160<a[0]<225),None)
            rows.append(dict(name=name,party=party,age=age,votes=nums[2],rank=int(w[4])))
    return results

def get(url):
    if not url.startswith('https://www.eci.gov.in/'):raise ValueError(url)
    with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=60) as r:
        return r.read()

if __name__=='__main__':
    folder=pathlib.Path(sys.argv[1])
    for year,category in [(2009,98),(2014,97),(2019,1551)]:
        catalogue=json.loads(get('https://www.eci.gov.in/eci-backend/public/api/old-assebly-by-election-innerpage-data?categories='+str(category)))
        report,=[x for x in catalogue['obsData'] if 'wise detailed' in x['heading'].lower()]
        url,=[x['record_location'] for x in report['attachments_details'] if x['record_realname'].endswith('.pdf')]
        data=get(url)
        path=folder/f'LS-{year}.pdf'
        path.write_bytes(data)
        with pymupdf.open(path) as doc:
            rows=extract(doc,year) if year==2019 else read_tables(doc,year)
        path.with_suffix('.json').write_text(json.dumps(dict(url=url,sha256=hashlib.sha256(data).hexdigest())))
        path.with_suffix('.rows').write_text(json.dumps(rows))
        print(year,len(rows),flush=True)
