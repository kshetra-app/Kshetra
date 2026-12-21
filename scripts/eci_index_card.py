"""Read ECI Assembly by-election index cards. Reject incomplete or inconsistent totals."""
import re
from datetime import datetime

def single_sheet(doc):
    """The 2019 Jind index card places both tables on one sheet."""
    text=' '.join(doc[0].get_text(sort=True).split())
    if not text.startswith('Election Commistion of India Bye Election,2019 Assembly Constituency of Haryana, JIND '):
        return None
    if not all(item in text for item in ('36 (GEN) Jind','Contested 19 2 0 21','Declaration Of result 31-01--2019',
        "Total votes polled for 'NOTA'[IV(5) + V(4)] 345", 'TOTAL 130483 31 130514')):
        return None
    rows=re.findall(r'(\d+) (.*?)\s*(?:FEMALE|MALE) (\d+) (?:GENERAL|GEN|SC|ST|OBC) (.*?) (\d+) (\d+) (\d+)(?= |$)',
                    text.partition('EVPostal Total ')[2].partition(' TOTAL ')[0])
    if len(rows)!=21 or [sum(int(row[j]) for row in rows) for j in (4,5,6)]!=[130483,31,130514]:
        return None
    if any(int(r[0])!=i or int(r[4])+int(r[5])!=int(r[6]) for i,r in enumerate(rows,1)):
        return None
    rows.sort(key=lambda r:-int(r[6]))
    people=[dict(name=r[1].strip(),age=int(r[2]),partySymbol=r[3],votes=int(r[6])) for r in rows[:3]]
    return dict(state='Haryana',year=2019,number=36,seat='Jind',date='2019-01-31',
                total=130514+345,nota=345,people=people)


def read_card(doc):
    if len(doc)==1:
        return single_sheet(doc)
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
        # Sonari's 2019 card prints a 2020 declaration. Never infer a day.
        if header.groups()!=('Assam','2019','106','Sonari'):
            return None
        date=None
    top=re.search(r'Total EVM (?:Postal )?Total |EVM Postal Total |EVM Postal Votes Total ',body,re.I)
    total=re.search(r' TOTAL (\d+) (\d+) (\d+)\b',body)
    if not total or not top:
        return None
    text=body[top.end():total.start()]
    matches=list(re.finditer(r'(\d+)\. (.*?) (Male|Female|Third Gender) (\d+) (?:GENERAL|GEN|SC|ST|OBC) (.*?) (\d+) (\d+) (\d+)(?= |$)',text,re.I))
    people=[]
    for i,m in enumerate(matches,1):
        if int(m[1])!=i or int(m[6])+int(m[7])!=int(m[8]):
            return None
        people.append(dict(name=m[2],age=int(m[4]),votes=int(m[8]),partySymbol=m[5]))
    unopposed=(len(people)==1 and total.groups()==('0','0','0') and nota[1]=='0'
               and bool(re.search(r'\bContested 1 0 0 1\b',front)))
    if (len(people)<2 and not unopposed) or sum(p['votes'] for p in people)!=int(total[3]) or int(total[1])+int(total[2])!=int(total[3]):
        return None
    people.sort(key=lambda p:-p['votes'])
    # Perambur reports an anomalous age at rank 37. Validate every
    # vote sum, but only emit ages for validated podium candidates.
    if any(not 25<=p['age']<=110 for p in people[:3]):
        return None
    if unopposed:
        people[0]['votes']=None
    if any(x['votes']==y['votes'] for x,y in zip(people[:3],people[1:4])):
        return None
    return dict(state=header[1],year=int(header[2]),number=int(header[3]),seat=header[4],
                date=datetime.strptime(date[1],'%d-%m-%Y').date().isoformat() if date else None,
                total=None if unopposed else int(total[3])+int(nota[1]),
                nota=None if unopposed else int(nota[1]),people=people[:3])
