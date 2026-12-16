"""Export official parliamentary evidence for review without promoting it to the app."""
import csv, hashlib, json, pathlib, sys

def export(folder, output):
    with output.open('w',encoding='utf-8-sig',newline='') as f:
        writer=csv.writer(f)
        writer.writerow(['Election','State at election','PC number','Seat','Place','Name as extracted','Party','Votes','Age if published','Report total','Detailed page','Summary page','ECI report','Status'])
        for year in (1999,2004,2009,2014,2019,2024):
            path=folder/f'LS-{year}.rows'
            meta=json.loads(path.with_suffix('.json').read_text())
            sources=meta if isinstance(meta,list) else [meta]
            files=[folder/f'{year} (Vol {v}).pdf' for v in ('I','II')] if year<=2004 else [path.with_suffix('.pdf')]
            for file,source in zip(files,sources,strict=True):
                if hashlib.sha256(file.read_bytes()).hexdigest()!=source['sha256']:
                    raise ValueError(file)
            seen=set()
            for seat in json.loads(path.read_text()):
                identity=seat['state'],seat['no']
                if identity in seen or not all(identity) or not seat['name']:
                    raise ValueError((year,identity))
                seen.add(identity)
                rows=seat['rows']
                if seat.get('unopposed'):
                    if len(rows)!=1 or rows[0]['votes'] is not None or hashlib.sha256((folder/'Surat-2024.pdf').read_bytes()).hexdigest()!=seat['sha256']:
                        raise ValueError(identity)
                elif sum(x['votes'] for x in rows)>seat['total'] or rows!=sorted(rows,key=lambda r:-r['votes']):
                    raise ValueError(identity)
                for place,c in enumerate(rows,1):
                    if not c['party'] or not c['name'] or c['party'].upper()=='NOTA':
                        raise ValueError(identity)
                    writer.writerow([year,*identity,seat['name'],place,c['name'],c['party'],c['votes'],c.get('age'),seat['total'],seat['page'],seat.get('summaryPage'),seat.get('url',sources[0]['url'])+'#page='+str(seat['page']),'Unopposed' if seat.get('unopposed') else 'For review'])
            print(year,len(seen))

if __name__=='__main__':
    export(pathlib.Path(sys.argv[1]),pathlib.Path(sys.argv[2]))
