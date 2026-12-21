"""Extract ECI detailed tables for review. pip install pymupdf. Never infer missing rows."""
import json, re, sys, hashlib, pathlib
import pymupdf
def lines_for(page):
    words=page.get_text('words')
    sex=next((w for w in words if w[4] in ('GENDER','SEX')),None)
    if not sex or not any(w[4] in ('MALE','FEMALE') for w in words):
        return page.get_text(sort=True).splitlines()
    sx,sy=sex[:2]
    lines=[]
    bucket=[]
    def emit():
        if not bucket:return
        front=[w[4] for w in bucket if w[0]<sx-12]
        rest=[w[4] for w in bucket if w[0]>=sx-12]
        lines.append(' '.join(front+rest))
        bucket.clear()
    for w in words:
        x,y,_,_,t=w[:5]
        if y<sy+5 or t.startswith('ST') and x>page.rect.width*.85:continue
        if t=='Constituency' or t in ('TURN','TURNOUT','TOTAL:','Page') or (t.isdigit() and x<sx-35 and int(t)<100 and not (bucket and bucket[0][4]=="Constituency" and len(bucket)==1)):
            emit()
        bucket.append(w)
    emit()
    return lines
def rotated(doc):
    out=[]
    seat=None
    for pg in doc:
        text=pg.get_text()
        if 'DETAILED RESULTS' not in text:continue
        for part in re.split(r'(?m)(?=^Constituency\s*$|^TOTAL:|^\. )',text):
            line=' '.join(part.split())
            m=re.match(r'Constituency\s*\.\s*(\d+)\.\s+(.+)',line)
            if m:
                seat=dict(no=int(m[1]),name=re.sub(r' \((SC|ST)\)$','',m[2]),page=pg.number+1,rows=[])
                continue
            if not seat:continue
            rows=seat['rows']
            m=re.match(r'TOTAL:\s+(\d+) (\d+) (\d+)',line)
            if m:
                if (len(rows)>=2 and sorted(x['rank'] for x in rows)==list(range(1,len(rows)+1))
                    and sum(x['votes'] for x in rows)==int(m[3])==int(m[1])+int(m[2])):
                    rows.sort(key=lambda r:-r['votes'])
                    if len(rows)<4 or rows[2]['votes']>rows[3]['votes']:
                        out.append({**seat,'total':int(m[3]),'rows':rows[:3]})
                seat=None
                continue
            m=re.match(r'\. (.+?) [MF] (\d+) (\d+) ([A-Za-z0-9() .+-]+?) (\d+) (GEN|SC|ST) (\d+) (\d+)\b',line)
            if m and int(m[2])+int(m[3])==int(m[7]):
                rows.append(dict(name=m[1],party=m[4].replace(' ',''),age=int(m[5]),votes=int(m[7]),rank=int(m[8])))
    return out

def parse(path):
    if hashlib.sha256(path.read_bytes()).hexdigest()!=json.loads(path.with_suffix('.json').read_text())['sha256']:
        raise ValueError('PDF digest mismatch')
    results=[]
    seat=None
    with pymupdf.open(path) as doc:
        if path.stem in ('HR-2005','JH-2005','BR-2005-feb','BR-2005-oct'):
            seats=rotated(doc)
            expected={'HR':90,'JH':81,'BR':243}[path.stem[:2]]
            if sorted(x['no'] for x in seats)!=list(range(1,expected+1)):raise ValueError(path)
            return seats
        for page in doc:
            raw=page.get_text()
            if 'CANDIDATE' not in raw or 'PARTY' not in raw or not ('SEX' in raw or 'GENDER' in raw):continue
            if 'POSTAL' not in raw and 'VOTES' not in raw:continue
            for line in lines_for(page):
                line=' '.join(line.split())
                if re.search(r'as\s+per\s+form\s+7|CAND\s+SL\.',raw,re.I) or path.stem=='MH-2009':
                    line=re.sub(r'^\d+\s+(\d+)\s+(?=[A-Za-z])',r'\1 ',line)
                if path.stem in ('GJ-2007','HP-2007') and re.match(r'^\d+\.\s+.*TOTAL ELECTORS',line):
                    line='Constituency '+line
                if 'DETAILED RESULTS' in raw and re.fullmatch(r'\d+\.\s+[A-Z][A-Z .()-]*',line):
                    line='Constituency '+line
                match=re.match(r'Constituency\s*:?\s*(\d+)\s*[.-]\s*(.+)',line,re.I)
                if match:
                    name=re.split(r'\s*\(?\s*TOTAL ELECTORS|\s+\((?:SC|ST|GEN|BL)\)',match[2],flags=re.I)[0].strip()
                    seat=dict(no=int(match[1]),name=name,page=page.number+1,rows=[])
                    continue
                if not seat or not line:continue
                total=re.search(r'VALID VOTES\s*:\s*(\d+)',line) or re.search(r'^(?:TURN\s*OUT\s*)?TOTAL\s*:\s*\d+\s+\d+\s+(\d+)',line)
                if total:
                    rows=seat['rows']
                    if rows and int(total[1])==sum(r['votes'] for r in rows) and sorted(r['rank'] for r in rows)==list(range(1,len(rows)+1)):
                        seat['total']=int(total[1])
                        seat['nota']=sum(r['votes'] for r in rows if r['party']=='NOTA')
                        seat['rows']=sorted([r for r in rows if r['party']!='NOTA'],key=lambda r:-r['votes'])
                        if len(seat['rows'])>=2 and (len(seat['rows'])<=3 or seat['rows'][2]['votes']>seat['rows'][3]['votes']):
                            seat['rows']=seat['rows'][:3]
                            results.append(seat)
                    seat=None
                    continue
                if path.stem in ('AP-2004','AP-2009') and seat['rows'] and re.fullmatch(r'[A-Z .()@/-]+',line) and not line.startswith(('DETAILED','VALID','CANDIDATE','NO.','GENERAL','SEX','PARTY')):
                    seat['rows'][-1]['name']+=' '+line
                    continue
                m=re.fullmatch(r'(\d+)\s+\.?\s*(.+?)\s+(?:M|F|MALE|FEMALE|OTHERS|THIRD(?: GENDER)?)(?!\s+[MF]\s+\d+\s+(?:GEN|SC|ST))\s+(\d+)\s+(?:GEN|GENERAL|SC|ST|OBC|BL)\s+(\S+)(?:\s+.*?)?\s+(\d+)\s+(\d+)\s+(\d+)(?:\s+\d+(?:\.\d+)?%?){0,2}',line,re.I)
                if not m and int(path.stem[-4:])<2009:
                    m=re.fullmatch(r'(\d+)\s+\.?\s*(.+?)\s+(?:M|F|MALE|FEMALE|OTHERS|THIRD(?: GENDER)?)(?!\s+[MF]\s+\d+\s+(?:GEN|SC|ST))\s+(?:(\d+)\s+(?:GEN|GENERAL|SC|ST|OBC|BL)\s+)?(\S+)(?:\s+.*?)?\s+(\d+)\s+(\d+)\s+(\d+)(?:\s+\d+(?:\.\d+)?%?){0,2}',line,re.I)
                if m and int(m[5])+int(m[6])==int(m[7]):
                    seat['rows'].append(dict(rank=int(m[1]),name=m[2],party=m[4],votes=int(m[7]),age=int(m[3]) if m[3] else None))
                    continue
                m=re.match(r'(\d+)\s+.*?NOTA\s+(?:NOTA\s+)?(\d+)\s+(\d+)\s+(\d+)\b',line,re.I)
                if m and int(m[2])+int(m[3])==int(m[4]):
                    seat['rows'].append(dict(rank=int(m[1]),name='NOTA',party='NOTA',votes=int(m[4])))
                    continue
                m=re.fullmatch(r'(\d+)\s*\.?\s+(.+?)\s+[MF]\s+(\S+)\s+(\d+)\s+\d+\.\d+%',line)
                if m:seat['rows'].append(dict(rank=int(m[1]),name=m[2],party=m[3],votes=int(m[4])))
    return results
if __name__=='__main__':
    for path in sorted(pathlib.Path(sys.argv[1]).glob('*.pdf')):
        if path.stem not in ('BR-2005-feb','BR-2005-oct') and not re.fullmatch(r'[A-Z]{2}-\d{4}',path.stem) or path.stem.startswith('LS-'):continue
        out=path.with_suffix('.rows')

        data=parse(path)
        out.write_text(json.dumps(data))
        print(path.stem,len(data),flush=True)
