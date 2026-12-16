"""Read-only field comparison. Run after eci_assembly_reports.py and eci_extract_results.py.
Usage: python scripts/eci_audit_results.py CACHE_FOLDER OUTPUT.csv
A match only covers the fields compared. No fuzzy joins or mutation of production records.
"""
import csv, json, pathlib, re, sys
from collections import Counter, defaultdict

slots = ('winner', 'firstRunnerUp', 'secondRunnerUp')
def norm(value):
    return re.sub(r'[\W_]', '', str(value).casefold())

def audit(folder, output):
    index = defaultdict(list)
    for path in folder.glob('*.rows'):
        code, year = path.stem.split('-')
        for seat in json.loads(path.read_text()):
            index[code, int(year), norm(seat['name'])].append(seat)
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
                    if code == 'LOK-SABHA' and y!=2024:
                        emit(*row,'Quarantined synthetic parliamentary result')
                        continue
                    if c.get('electionType') == 'BYPOLL':
                        emit(*row,'By-election evidence required')
                        continue
                    state = 'LS' if code=='LOK-SABHA' else 'AP' if code == 'TS' and y <= 2014 else code
                    report = f'{state}-{y}'
                    choices = index.get((state,y,norm(name)),[])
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
                    for i,k in enumerate(slots):
                        candidate = c.get(k)
                        official = seat['rows'][i] if i<len(seat['rows']) else None
                        if not candidate or not official:
                            if candidate or official:
                                diffs.append(k)
                            continue
                        for field in ('name','party','votes','age'):
                            if field=='age' and official.get(field) is None:
                                continue
                            if (norm(candidate.get(field)) != norm(official[field]) if field=='name' else candidate.get(field)!=official[field]):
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
