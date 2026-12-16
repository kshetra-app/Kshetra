"""Recover historical parliamentary contests from ECI Vol I, checked against Vol II."""
import hashlib, json, pathlib, re, sys, urllib.request
import pymupdf

def load(folder, year, volume):
    base='https://www.eci.gov.in/eci-backend/public/api/old-site-statistical-report-data?docid='
    url=base+{1999:'4125',2004:'4126'}[year]
    def get(link):
        if not link.startswith('https://www.eci.gov.in/'):
            raise ValueError('Unexpected source')
        with urllib.request.urlopen(urllib.request.Request(link,headers={'User-Agent':'Mozilla/5.0'}),timeout=60) as response:
            return response.read()
    files=json.loads(get(url))['results']['data'][0]['document_attach']
    name=f'{year} (Vol {volume}).pdf'
    link,=[x['record_location'] for x in files if x['record_realname']==name]
    data=get(link)
    if not data.startswith(b'%PDF'):raise ValueError(name)
    (folder/name).write_bytes(data)
    return pymupdf.open(folder/name),dict(url=link,sha256=hashlib.sha256(data).hexdigest())

def extract(doc,summary):
    lookup={}
    for pg in summary:
        text=' '.join(pg.get_text(sort=True).split())
        m=re.search(r'STATE/UT\s*:\s*(.+?) CODE\s*:\s*(\w+) CONSTITUENCY\s*:\s*(.+?) NO\s*:\s*(\d+)',text)
        v=re.search(r'Winner.*?\b(\d{4,})\b.*?Runner up.*?\b(\d{4,})\b.*?MARGIN\s*:\s*(\d+)',text,re.I)
        if m and v and int(v[1])-int(v[2])==int(v[3]):
            key=(int(m[4]),int(v[1]),int(v[2]))
            if key in lookup:raise ValueError('Ambiguous constituency')
            lookup[key]=dict(state=m[1],code=m[2],summaryName=m[3],summaryPage=pg.number+1)
    out=[]
    seat=None
    for pg in doc:
        raw=pg.get_text(sort=True)
        if 'rptDetailedResults' not in raw:continue
        continuation=False
        for line in raw.splitlines():
            line=' '.join(line.split())
            if not line:continue
            if continuation and re.match(r'^[A-Z(]',line) and not line.startswith(('TOTAL:', 'ELECTORS', 'VALID VOTES','Constituency')):
                rows[-1]['name']+=' '+line
                continue
            continuation=False
            m=re.fullmatch(r'Constituency\s*:?\s*(\d+)\s*\.?\s+(.+)',line)
            if m:
                seat=dict(no=int(m[1]),name=m[2],page=pg.number+1,rows=[])
                continue
            if not seat:continue
            rows=seat['rows']
            total=re.search(r'VALID VOTES\s*:?\s*(\d+)',line) or re.match(r'TOTAL:\s+\d+\s+\d+\s+(\d+)',line)
            if total:
                rows.sort(key=lambda c:-c['votes'])
                if (len(rows)>=2 and sum(c['votes'] for c in rows)==int(total[1])
                    and sorted(c['rank'] for c in rows)==list(range(1,len(rows)+1))
                    and (len(rows)<4 or rows[2]['votes']>rows[3]['votes'])):
                    info=lookup.get((seat['no'],rows[0]['votes'],rows[1]['votes']))
                    if info:
                        out.append({**seat,**info,'total':int(total[1]),'rows':rows[:3]})
                seat=None
                continue
            m=re.fullmatch(r'(\d+)\s*\.\s+(.+)\s+[MF]\s+(\d+)\s+(?:SC|ST|GEN)\s+(\S+)\s+(\d+)\s+(\d+)\s+(\d+)',line)
            if m and int(m[5])+int(m[6])==int(m[7]):
                continuation=True
                rows.append(dict(rank=int(m[1]),name=m[2],age=int(m[3]),party=m[4],votes=int(m[7])))
                continue
            m=re.fullmatch(r'(\d+)\s*\.\s+(.+)\s+[MF]\s+(\S+)\s+(\d+)\s+[\d.]+%',line)
            if m:continuation=True;rows.append(dict(rank=int(m[1]),name=m[2],party=m[3],votes=int(m[4])))
    return out

if __name__=='__main__':
    folder=pathlib.Path(sys.argv[1])
    for year in (1999,2004):
        doc,a=load(folder,year,'I')
        summary,b=load(folder,year,'II')
        rows=extract(doc,summary)
        (folder/f'LS-{year}.json').write_text(json.dumps([a,b]))
        (folder/f'LS-{year}.rows').write_text(json.dumps(rows))
        print(year,len(rows))
