"""Read-only field comparison. Run after eci_assembly_reports.py and eci_extract_results.py.
Usage: python scripts/eci_audit_results.py CACHE_FOLDER OUTPUT.csv
A match only covers the fields compared. No fuzzy joins or mutation of production records.
"""
import csv, json, pathlib, re, sys
from collections import Counter, defaultdict

slots = ('winner', 'firstRunnerUp', 'secondRunnerUp')
def norm(value):
    return re.sub(r'[\W_]', '', str(value).casefold())

def check_counting_page(url, contest):
    import html, urllib.request
    if not re.fullmatch(r'(?:https://web\.archive\.org/web/\d+/)?https://results\.eci\.gov\.in/ResultAcBye[A-Za-z]+\d{4}/Constituencywise[A-Za-z0-9]+\.htm',url):
        return False
    if str(contest['year'])+'/Constituencywise' not in url:
        return False
    with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=30) as response:
        page=response.read().decode('utf8')
    totals=[]
    for row in re.findall('<tr[^>]*>(.*?)</tr>',page,re.S|re.I):
        cells=[html.unescape(re.sub('<[^>]+>','',t)).strip() for t in re.findall('<td[^>]*>(.*?)</td>',row,re.S|re.I)]
        if len(cells)!=7 or not cells[0].isdigit() or norm(cells[1]) in ('nota','noneoftheabove'):
            continue
        evm,postal,votes=map(int,cells[3:6])
        if evm+postal!=votes:
            return False
        totals.append((votes,norm(cells[1])))
    totals.sort(reverse=True)
    return totals[:3]==[(contest[k]['votes'],norm(contest[k]['name'])) for k in slots]

def check_card(url, contest, cached=None):
    import io, urllib.request
    if not url.startswith('https://www.eci.gov.in/eci-backend/public/'):
        return []
    if cached:
        raw=cached.read_bytes()
    else:
        with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=30) as response:
            raw=response.read()
    if raw.startswith(b'%PDF'):
        import pymupdf
        from eci_index_card import read_card
        with pymupdf.open(stream=raw,filetype='pdf') as doc:
            card=read_card(doc)
            if card:
                if card['year']!=contest['year'] or (contest.get('resultDate') and card['date']!=contest['resultDate']):
                    return []
                if contest.get('historicalConstituencyNumber') not in (None,card['number']):
                    return []
                if [norm(p['name']) for p in card['people']] != [norm(contest[k]['name']) for k in slots if contest.get(k)]:
                    return []
                if cached and (card['total']!=contest.get('totalValidVotes') or card['nota']!=contest.get('notaVotes')):
                    return []
                return [(p['votes'],p['age']) for p in card['people']]
            if cached:
                return []
            text=' '.join(doc[1].get_text(sort=True).split()).split('Total EVM',1)[1]
            ages=re.findall(r'(?:Male|Female) (\d+) ',text)
            totals=[int(v) for g,b,v in re.findall(r'\b(\d+) (\d+) (\d+)\b',text) if int(g)+int(b)==int(v)]
            return list(zip(totals,map(int,ages)))[:3]
    if raw.startswith(b'PK'):
        import openpyxl
        book=openpyxl.load_workbook(io.BytesIO(raw),data_only=True,read_only=True)
        try:
            rows=[[x for x in row if x is not None] for row in book.active.values]
            candidates=[r for r in rows if len(r)==10 and str(r[2]).lower() in ('male','female','third')]
            if contest.get('unopposed'):
                if (len(candidates)==1 and int(candidates[0][9])==0
                    and norm(candidates[0][1])==norm(contest['winner']['name'])
                    and any(len(r)>2 and r[1]=='Contested' and int(r[-1])==1 for r in rows)):
                    return [(None,int(candidates[0][3]))]
                return []
            if any(int(r[7])+int(r[8])!=int(r[9]) for r in candidates):
                return []
            return sorted([(int(r[9]),int(r[3])) for r in candidates],reverse=True)[:3]
        finally:
            book.close()
    return []

def verify_2018(folder, code, key, contest):
    """ECI report 9899 contains multiple Assembly sheets, without ages."""
    import hashlib, openpyxl
    from urllib.parse import quote
    archive = folder/'bye18.xlsx'
    if hashlib.sha256(archive.read_bytes()).hexdigest() != 'e3909784f40ce045f475dc199528632d8b2178b8a20505413c908f153eef77f0':
        raise ValueError('Unexpected ECI workbook revision')
    index = ['ML51','ML35','GJ72','JH71','KA21','MH285','KA183'].index(code+key)
    book = openpyxl.load_workbook(archive, read_only=True, data_only=True)
    try:
        sheet = book.worksheets[index]
        rows = list(sheet.values)
        url = json.loads((folder/'bye18.json').read_bytes())['record_location']
        if contest['resultSourceUrl'] != url+'#'+quote(sheet.title) or not sheet.title.startswith(key+'-'):
            return False
        n = rows[11][5]
        people = sorted(rows[40:40+n],key=lambda p:p[3],reverse=True)
        actual = [contest[k] for k in slots if contest.get(k)]
        if len(actual)!=min(n,3) or contest['historicalConstituencyNumber']!=int(key):
            return False
        for candidate, record in zip(people,actual):
            name = re.sub(r"""\s+(?:['"]E['"]|€)$""","",candidate[1].strip())
            # South Tura spelling corroborated at https://indianexpress.com/article/north-east-india/meghalaya/meghalaya-bypolls-cm-wins-conrad-sangma-south-tura-udp-bags-ranikor-5327927/
            if code=='ML' and key=='51' and name=='Charlotte W Momn (W)' and candidate[3]==5235:
                name='Charlotte W Momin'
            if norm(name)!=norm(record['name']) or record.get('votes','Nil')!=candidate[3]:
                return False
        if n==1:
            return contest.get('unopposed') and rows[30][5]==people[0][3]=='Nil'
        return (sum(p[3] for p in people)==rows[30][5] and rows[32][5]==contest['notaVotes']
                and rows[30][5]+rows[32][5]==contest['totalValidVotes'])
    finally:
        book.close()

AR_SUMMARY_URL = 'https://www.eci.gov.in/eci-backend/public/all_files/AE-2024-statistical-report-AR/8-Constituency-Data-Summery-Report.pdf'
AR_SUMMARY_SHA256 = '5cc3c8d7cabca189da068b5bc9f28f3f3687d38655f2b1269f0fd5926df99995'

def unopposed_arunachal(folder):
    """Report 10 excludes uncontested seats. Read report 8 independently."""
    import hashlib, pymupdf
    path = folder/'AR-2024-summary.pdf'
    if not path.exists():
        return {}
    if hashlib.sha256(path.read_bytes()).hexdigest() != AR_SUMMARY_SHA256:
        raise ValueError('Unreviewed Arunachal constituency summary revision')
    result = {}
    with pymupdf.open(path) as doc:
        for page in doc:
            text = ' '.join(page.get_text().split())
            match = re.search(r'WINNER BHARATIYA JANATA PARTY (.*?) - RUNNER-UP MARGIN - .*?AC- (\d+): (.*?) \(ST\) WAS UNCONTESTED', text)
            if match and int(match[2]) == page.number+1:
                result[match[2]] = (norm(match[1]),norm(match[3]))
    return result

def audit(folder, output):
    uncontested = unopposed_arunachal(folder)
    cards={}
    if '--cached-index-cards' in sys.argv:
        for manifest in (folder/'cards19').glob('*.json'):
            for i,item in enumerate(json.loads(manifest.read_bytes())):
                pdf=manifest.with_name(f'{manifest.stem}-{i}.pdf')
                if pdf.exists():
                    cards[item['record_location']]=pdf
    index = defaultdict(list)
    for path in folder.glob('*.rows'):
        if path.stem=='BR-2005':continue
        for seat in json.loads(path.read_text()):
            index[path.stem, norm(seat['name'])].append(seat)
    counts = Counter()
    used = set()
    with output.open('w', newline='', encoding='utf-8-sig') as stream:
        writer = csv.writer(stream)
        writer.writerow(['archive','key','year','recorded seat','status','report','page','fields to review'])
        def emit(code,key,y,name,status,report='',page='',fields=''):
            counts[status] += 1
            writer.writerow([code,key,y,name,status,report,page,fields])
        paths = list(pathlib.Path('data/historical/podiums').glob('*-podium.json'))
        paths.append(pathlib.Path('archive/quarantine/lok-sabha-podium.json'))
        for path in sorted(paths):
            code = path.stem.removesuffix('-podium').upper()
            for key, contests in json.loads(path.read_text(encoding='utf8')).items():
                for c in contests:
                    y = int(c['year'])
                    if not 1999 <= y <= 2026:
                        continue
                    name = c.get('historicalConstituencyName') or c.get('constituencyName','')
                    row = (code if code!='LOK-SABHA' else 'QUARANTINED LS',key,y,name)
                    if code == 'LOK-SABHA':
                        emit(*row,'Quarantined synthetic parliamentary result' if y!=2024 else 'Quarantined parliamentary record')
                        continue
                    if c.get('electionType') == 'BYPOLL':
                        url=c.get('resultSourceUrl') or ''
                        workbook = (y==2018 and '#' in url and (folder/'bye18.xlsx').exists()
                                    and (folder/'bye18.json').exists() and url.split('#')[0] ==
                                    json.loads((folder/'bye18.json').read_bytes())['record_location'])
                        if '--check-cards' in sys.argv or url in cards or workbook:
                            try:
                                if workbook:
                                    if verify_2018(folder,code,key,c):
                                        emit(*row,'Unopposed winner agrees' if c.get('unopposed') else 'By-election names and votes agree',url)
                                        continue
                                    raise ValueError('Workbook mismatch')
                                if check_counting_page(url,c):
                                    emit(*row,'By-election names and votes agree',url)
                                    continue
                                card=check_card(url,c,cards.get(url))
                                if card and card==[(c[k].get('votes'),c[k]['age']) for k in slots if c.get(k)]:
                                    emit(*row,'Unopposed winner and age agree' if c.get('unopposed') else 'By-election votes and ages agree',url)
                                    continue
                            except Exception as error:
                                print(code,key,y,str(error)[:100])
                        emit(*row,'By-election evidence required')
                        continue
                    if code=='AR' and y==2024 and key in uncontested:
                        winner=c.get('winner') or {}
                        source=AR_SUMMARY_URL+'#page='+key
                        if (c.get('unopposed') and c.get('resultSourceUrl')==source
                                and uncontested[key]==(norm(winner.get('name')),norm(name))
                                and winner.get('party')=='BJP' and winner.get('votes') is None
                                and winner.get('voteShare') is None and c.get('totalValidVotes') is None
                                and not any(c.get(k) for k in slots[1:])
                                and not any(k.startswith('margin') for k in c)):
                            emit(*row,'Unopposed winner agrees',source,key)
                            continue
                    state = 'LS' if code=='LOK-SABHA' else 'AP' if code == 'TS' and y <= 2014 else code
                    report = f'{state}-{y}'
                    if report=='BR-2005':
                        report+='-'+{2:'feb',10:'oct'}.get(c.get('electionMonth'),'unknown')
                    choices = index.get((report,norm(name)),[])
                    if len(choices)>1 and c.get('historicalConstituencyNumber'):
                        choices=[s for s in choices if str(s['no'])==str(c['historicalConstituencyNumber'])]
                    if len(choices) != 1:
                        emit(*row,'No unique report seat',report)
                        continue
                    seat = choices[0]
                    identity = (report,seat['no'])
                    diffs = []
                    if c.get('historicalConstituencyNumber') and str(c['historicalConstituencyNumber']) != str(seat['no']):
                        diffs.append('historic number')
                    if c.get('totalValidVotes') != seat['total']:
                        diffs.append('total')
                    tied = len(seat['rows'])==4 and seat['rows'][2]['votes']==seat['rows'][3]['votes']
                    people=[c.get(k) for k in slots]
                    if tied:
                        if people[2] or len(c.get('jointThird',[]))!=2:diffs.append('joint third')
                        people=people[:2]+c.get('jointThird',[])
                    for i,candidate in enumerate(people):
                        k=slots[i] if i<3 else 'jointThird'
                        official = seat['rows'][i] if i<len(seat['rows']) else None
                        if not candidate or not official:
                            if candidate or official:
                                diffs.append(k)
                            continue
                        for field in ('name','party','votes','age'):
                            if field=='age' and official.get(field) is None:
                                continue
                            if (norm(candidate.get(field)) != norm(official[field]) if field=='name' else candidate.get(field)!=official[field]):
                                if field=='name' and '--check-wrapped' in sys.argv:
                                    from eci_wrapped_names import confirmed
                                    if confirmed(folder,report,seat,official,candidate.get('name') or ''):
                                        continue
                                diffs.append(k+'.'+field)
                        if seat['total'] and (candidate.get('voteShare') is None or abs(candidate['voteShare']-100*official['votes']/seat['total'])>.00501):
                            diffs.append(k+'.share')
                    for i,j,field in [(0,1,'marginWinnerToRunnerUp1'),(0,2,'marginWinnerToRunnerUp2'),(1,2,'marginRunnerUp1ToRunnerUp2')]:
                        if j<len(seat['rows']) and c.get(field)!=seat['rows'][i]['votes']-seat['rows'][j]['votes']:
                            diffs.append(field)
                    if identity in used:
                        diffs.append('duplicate match')
                    if not diffs:
                        used.add(identity)
                    emit(*row,'Review' if diffs else 'Compared fields agree',report,seat['page'],', '.join(diffs))
    print(counts)

if __name__ == '__main__':
    audit(pathlib.Path(sys.argv[1]),pathlib.Path(sys.argv[2]))
