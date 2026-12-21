"""Recover complete candidate names from the original ECI PDF column, without fuzzy matching."""
import hashlib
import json
import re
from functools import lru_cache

def normalized(text):
    return re.sub(r'[\W_]', '', text.casefold())

@lru_cache(maxsize=1)
def verified_pdf(directory, report):
    import pymupdf
    raw=(directory/(report+'.pdf')).read_bytes()
    info=json.loads((directory/(report+'.json')).read_bytes())
    if hashlib.sha256(raw).hexdigest()!=info['sha256']:
        raise ValueError('Source digest mismatch for '+report)
    return pymupdf.open(stream=raw,filetype='pdf')

@lru_cache(maxsize=8)
def words_on_page(directory,report,page):
    return verified_pdf(directory,report)[page-1].get_text('words')

def column_name(words, candidate):
    # Require a unique total in the votes column, a rank on the left and the gender delimiter.
    hits=[]
    for x,y,_,_,text,*_ in words:
        if x<360 or text!=str(candidate['votes']):continue
        # With zero postal ballots the general and total columns repeat the
        # same count. Only the rightmost copy is the result for this row.
        if any(w[0]>x and abs(w[1]-y)<=3 and w[4]==text for w in words):continue
        row=sorted(w for w in words if abs(w[1]-y)<=3)
        genders=[w for w in row if 140<w[0]<310 and w[4] in ('M','F','MALE','FEMALE')]
        if not genders:continue
        end=genders[-1][0]
        ranks=[w for w in row if w[0]<120 and w[4].rstrip('.')==str(candidate['rank'])]
        if not ranks:continue
        start=ranks[-1][0]
        names=[w for w in row if start<w[0]<end-4 and w[4]!='.']
        if not names:continue
        first=' '.join(w[4] for w in names)
        if normalized(first)!=normalized(candidate['name']):continue
        left=names[0][0]
        pieces=[first]
        baseline=y
        for _ in range(4):
            following=[w for w in words if baseline+4<w[1]<=baseline+16 and start-4<=w[0]<end+5]
            if not following:break
            yy=min(w[1] for w in following)
            line=sorted(w for w in following if abs(w[1]-yy)<3)
            if abs(line[0][0]-left)>2 or any(w[0]>=end-4 or w[4].isdigit() for w in line):break
            pieces.append(' '.join(w[4] for w in line))
            baseline=yy
        hits.append(' '.join(pieces))
    return hits[0] if len(hits)==1 else None

def read_name(directory,report,seat,candidate):
    page=int(seat['page'])
    name=column_name(words_on_page(directory,report,page),candidate)
    if name or page>=len(verified_pdf(directory,report)):
        return name
    words=words_on_page(directory,report,page+1)
    stop=min((w[1] for w in words if w[4].lower().startswith('constituency')),default=0)
    return column_name([w for w in words if w[1]<stop],candidate)

def confirmed(directory,report,seat,candidate,expected):
    if not normalized(expected).startswith(normalized(candidate['name'])):return False
    if not (directory/(report+'.pdf')).exists() or 'rank' not in candidate:return False
    name=read_name(directory,report,seat,candidate)
    return bool(name and normalized(name)==normalized(expected))
