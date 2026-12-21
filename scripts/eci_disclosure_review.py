"""Identify missing and reused filing references. Does not certify financial or legal claims."""
import csv, json, pathlib, re, sys
from collections import Counter
from urllib.parse import urlsplit, parse_qs

def audit(output):
    rows=[]
    for file in sorted(pathlib.Path('data/historical/podiums').glob('??-podium.json')):
        for seat,contests in json.loads(file.read_bytes()).items():
            for item in contests:
                year=item['year']
                if not 1999<=year<=2026:continue
                people=[item.get(k) for k in ('winner','firstRunnerUp','secondRunnerUp')]+item.get('jointThird',[])
                for person in people:
                    if not person:continue
                    link=person.get('affidavitUrl') or ''
                    url=urlsplit(link)
                    match=re.fullmatch(r'/([^/]+((?:19|20)\d{2}))/candidate\.php',url.path,re.I)
                    ids=parse_qs(url.query).get('candidate_id',[])
                    key=''
                    status='Missing link' if not link else 'Check reference'
                    if match and url.hostname in ('www.myneta.info','myneta.info') and len(ids)==1 and ids[0].isdigit():
                        key=match[1].lower()+'/'+ids[0]
                        status='Year mismatch' if person.get('affidavitElectionYear',int(match[2]))!=year else 'Check identity and figures'
                    elif file.name=='ts-podium.json' and year==2009 and url.hostname in ('www.myneta.info','myneta.info') and url.path.lower()=='/ap09/candidate.php' and len(ids)==1 and ids[0].isdigit():
                        key='ap09/'+ids[0]
                        status='Check identity and figures'
                    rows.append([file.name[:2].upper(),seat,year,item.get('electionType',''),person.get('name'),link,key,status,person.get('photoUrl') or '',bool(person.get('photoVerified'))])
    counts=Counter(r[6] for r in rows if r[6] and r[7]=='Check identity and figures')
    for r in rows:
        if r[7]=='Check identity and figures' and counts[r[6]]>1:r[7]='Shared filing needs review'
    print(Counter(r[7] for r in rows))
    with output.open('w',encoding='utf-8-sig',newline='') as stream:
        writer=csv.writer(stream)
        writer.writerow(['State','Archive seat','Year','Type if labelled','Name','Filing','Reference','Review','Portrait URL','Marked verified'])
        for row in rows:
            writer.writerow(["'"+v if isinstance(v,str) and v.startswith(('=','+','-','@')) else v for v in row])

if __name__=='__main__':
    audit(pathlib.Path(sys.argv[1]))
