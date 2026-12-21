"""Read ECI Assembly by-election index cards. Reject incomplete or inconsistent totals."""
import re
from datetime import datetime


def read_card(doc):
    if len(doc)<2:
        return None
    front=' '.join(doc[0].get_text().split())
    header=re.search(r'ASSEMBLY ELECTIONS ONLY BYE ELECTION State: (.*?) District: .*?Year of Election: (\d{4}) Number & Name of Assembly Constituency: (\d+) : (.*?) Type of Constituency',front,re.I)
    nota=re.search(r"Total votes polled for '?NOTA'?\s*\[.*?\] (\d+)",front,re.I)
    if not header or not nota:
        return None
    body=' '.join(' '.join(p.get_text() for p in list(doc)[1:]).split())
    date=re.search(r'Date Of Declaration Of result (\d\d-\d\d-\d{4})',front+' '+body,re.I)
    if date and not date[1].endswith(header[2]):
        return None
    top=re.search(r'Total EVM (?:Postal )?Total |EVM Postal Total |EVM Postal Votes Total ',body,re.I)
    total=re.search(r' TOTAL (\d+) (\d+) (\d+)\b',body)
    if not total or not top:
        return None
    text=body[top.end():total.start()]
    matches=list(re.finditer(r'(\d+)\. (.*?) (Male|Female|Third Gender) (\d+) (?:GENERAL|GEN|SC|ST|OBC) (.*?) (\d+) (\d+) (\d+)(?= |$)',text,re.I))
    people=[]
    for i,m in enumerate(matches,1):
        if int(m[1])!=i or not 25<=int(m[4])<=110 or int(m[6])+int(m[7])!=int(m[8]):
            return None
        people.append(dict(name=m[2],age=int(m[4]),votes=int(m[8]),partySymbol=m[5]))
    if len(people)<2 or sum(p['votes'] for p in people)!=int(total[3]) or int(total[1])+int(total[2])!=int(total[3]):
        return None
    people.sort(key=lambda p:-p['votes'])
    if any(x['votes']==y['votes'] for x,y in zip(people[:3],people[1:4])):
        return None
    return dict(state=header[1],year=int(header[2]),number=int(header[3]),seat=header[4],
                date=datetime.strptime(date[1],'%d-%m-%Y').date().isoformat() if date else None,
                total=int(total[3])+int(nota[1]),nota=int(nota[1]),people=people[:3])
