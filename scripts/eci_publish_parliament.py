"""Build the single historical Lok Sabha archive from the digest-checked ECI export."""
import csv, json, pathlib, sys, tempfile
from eci_parliament_review import export

# Short labels actually printed in the earlier ECI summaries.
labels = {
    'ANDAMAN & NICOB':'Andaman & Nicobar Islands',
    'ANDAMAN & NICOBAR ISLAND':'Andaman & Nicobar Islands',
    'ARUNACHAL PRADE':'Arunachal Pradesh',
    'DADRA & NAGAR H':'Dadra & Nagar Haveli',
    'HIMACHAL PRADES':'Himachal Pradesh',
    'NATIONAL CAPITAL':'NCT of Delhi',
    'NATIONAL CAPITAL TERRITOR':'NCT of Delhi',
    'NCT OF DELHI':'NCT of Delhi',
    'CHATTISGARH':'Chhattisgarh',
}

def build(folder):
    archive={}
    with tempfile.TemporaryDirectory() as tmp:
        source=pathlib.Path(tmp)/'review.csv'
        export(folder,source)
        with source.open(encoding='utf-8-sig') as stream:
            rows=list(csv.reader(stream))[1:]
    for year,raw,number,name,place,person,party,votes,_,total,page,_,link,status in rows:
        state=labels.get(raw.upper(),raw.title())
        report,anchor=link.split('#page=')
        if not report.startswith('https://www.eci.gov.in/') or anchor!=page or int(page)<1:
            raise ValueError(link)
        election=archive.setdefault(year,dict(sources=[],seats={}))
        sources=election['sources']
        if report not in sources:sources.append(report)
        identity=(state,int(number))
        seat=election['seats'].setdefault(identity,dict(state=state,number=int(number),
            name=name,source=sources.index(report),page=int(page),candidates=[]))
        people=seat['candidates']
        if len(people)+1!=int(place) or seat['name']!=name or len(people)>=3:
            raise ValueError((year,identity,place))
        if status=='Unopposed':
            if (year,state,name,place,votes)!=('2024','Gujarat','Surat','1',''):
                raise ValueError(identity)
            seat['unopposed']=True
        elif not votes or int(votes)<=0 or int(votes)>int(total):
            raise ValueError(identity)
        people.append(dict(name=person,party=party,votes=int(votes) if votes else None))
    for year,election in archive.items():
        seats=list(election['seats'].values())
        if len(seats)!=543 or len({(s['state'],s['name']) for s in seats})!=543:
            raise ValueError(year)
        for seat in seats:
            if len(seat['candidates'])<2 and not seat.get('unopposed'):raise ValueError(seat)
        election['seats']=seats
    return archive

if __name__=='__main__':
    target=pathlib.Path('data/historical/lok-sabha-results.json')
    target.write_bytes((json.dumps(build(pathlib.Path(sys.argv[1])),ensure_ascii=False,separators=(',',':'))+'\n').encode())
