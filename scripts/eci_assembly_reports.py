"""Cache public ECI general-election reports outside the repo. Python 3.11+."""
import json, re, sys, time, hashlib, urllib.request, pathlib, concurrent.futures
from urllib.parse import urlsplit
base='https://www.eci.gov.in/eci-backend/public'
codes='AP AR AS BR CG DL GA GJ HR HP JK JH KA KL MP MH MN ML MZ NL OD PB PY RJ SK TN TS TR UP UK WB'.split()
folder=pathlib.Path(sys.argv[1])
folder.mkdir(exist_ok=True,parents=True)
kerala_report='https://www.ceo.kerala.gov.in/pdf/GE-2021/statistical_report.pdf'
def get(url):
    host='www.ceo.kerala.gov.in' if url==kerala_report else 'www.eci.gov.in'
    if urlsplit(url).hostname!=host or not url.startswith('https://'): raise ValueError('Unexpected URL')
    with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=25) as r:
        if urlsplit(r.url).hostname!=host or urlsplit(r.url).scheme!='https':raise ValueError('redirect')
        body=r.read(100000001)
        if len(body)>100000000:raise ValueError('Report exceeds 100 MB')
        return body
def download(item):
    code,year,path=item
    key=f'{code}-{year}'
    meta=folder/(key+'.json')
    if meta.exists():return
    try:
        old=re.search('/files/file/([0-9]+)',path)
        new=re.search('statistical-report/ae/[0-9]+/([0-9]+)',path)
        if key=='KL-2021':
            urls=[kerala_report]
        elif new:
            doc=json.loads(get(base+'/api/election-result?category_id='+new[1]))
            urls=[r['pdf_zip_url'] for r in doc['results'] if 'detail' in r['title'].lower() and 'result' in r['title'].lower()]
        elif old:
            doc=json.loads(get(base+'/api/old-site-statistical-report-data?docid='+old[1]))
            files=doc['results']['data'][0]['document_attach']
            if key=='BR-2005':
                # Both elections are required. Never overwrite February with October.
                for month in ('feb','oct'):
                    link,=[r['record_location'] for r in files if r['record_realname']==f'2005-{month}.pdf']
                    body=get(link)
                    if not body.startswith(b'%PDF') or b'%%EOF' not in body[-2048:]:raise ValueError('Incomplete Bihar report')
                    (folder/f'{key}-{month}.pdf').write_bytes(body)
                    (folder/f'{key}-{month}.json').write_text(json.dumps(dict(report=path,url=link,sha256=hashlib.sha256(body).hexdigest())))
                return
            urls=[r['record_location'] for r in files if r['record_realname'].lower().endswith('.pdf') and ('detail' in r['record_realname'].lower() or r['record_realname']=='10.DEAILED RESULTS.pdf' or len(files)==1)]
        elif year==2023 and code in ['TS','MP','RJ','MZ','CG']:
            urls=[base+'/all_files/full-statistical-reports/'+path.split('-')[0]+'/2023'+('_Including' if code=='RJ' else '')+'/Detailed_Results.pdf']
        else:raise ValueError('unrecognised report format')
        if len(urls)!=1:raise ValueError('ambiguous report count '+str(len(urls)))
        body=get(urls[0])
        if not body.startswith(b'%PDF') or b'%%EOF' not in body[-2048:]:raise ValueError('not complete PDF')
        (folder/(key+'.pdf')).write_bytes(body)
        meta.write_text(json.dumps(dict(report=path,url=urls[0],sha256=hashlib.sha256(body).hexdigest())))
    except Exception as e:print(key,str(e)[:90],flush=True)
    time.sleep(.35)
if __name__=='__main__':
    # The detailed results omit ten uncontested Arunachal seats.
    from eci_audit_results import AR_SUMMARY_URL, AR_SUMMARY_SHA256
    summary = folder/'AR-2024-summary.pdf'
    if not summary.exists():
        body = get(AR_SUMMARY_URL)
        if hashlib.sha256(body).hexdigest() != AR_SUMMARY_SHA256:
            raise ValueError('Arunachal report 8 changed. Review it before importing.')
        summary.write_bytes(body)
    html=json.loads(get(base+'/api/get-election-data?page_seo_name=statistical-reports'))['cmsPagesData']['page_content']
    names=dict(zip(['Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chhattisgarh','Delhi','Goa','Gujarat','Haryana','Himachal Pradesh','Jammu &amp; Kashmir','Jharkhand','Karnataka','Kerala','Madhya Pradesh','Maharashtra','Manipur','Meghalaya','Mizoram','Nagaland','Odisha','Punjab','Puducherry','Rajasthan','Sikkim','Tamil Nadu','Telangana','Tripura','Uttar Pradesh','Uttarakhand','West Bengal'],codes,strict=True))
    items={}
    for row in html.split('<tr>'):
        code=names.get(re.sub('<[^>]+>','',row.split('</td>')[0]).strip())
        if not code:continue
        for path,y in re.findall('href="([^"]+)"[^>]*>\\s*(1999|20[012][0-9])',row):
            items.setdefault((code,int(y)),(code,int(y),path))
    items[('KL',2021)]=('KL',2021,kerala_report)
    print(len(items),len(set(c for c,y in items)),flush=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(download,sorted(items.values(),key=lambda x:x[1],reverse=True)))
