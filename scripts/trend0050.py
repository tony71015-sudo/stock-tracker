"""Small public price archive. No personal holdings are read."""
import csv, datetime as dt, json, math, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote
from zoneinfo import ZoneInfo

DATA=Path(__file__).resolve().parents[1]/'data'
DEST=DATA/'market'/'trend0050.json'

def read(path):
    return json.loads(path.read_text(encoding='utf8'))

def remote(url):
    req=urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0 (compatible; TradeCompass research)'})
    with urllib.request.urlopen(req,timeout=9) as r:
        return r.read(4000000).decode('utf-8-sig')

def indicator(key):
    try:
        if key.startswith('Y:'):
            code=key[2:]
            url='https://query1.finance.yahoo.com/v8/finance/chart/'+quote(code)+'?range=3mo&interval=1d'
            r=json.loads(remote(url))['chart']['result'][0]
            if r['meta']['symbol']!=code:raise ValueError('symbol')
            tz=ZoneInfo(r['meta']['exchangeTimezoneName'])
            pairs=[(dt.datetime.fromtimestamp(t,tz).date().isoformat(),v) for t,v in zip(r['timestamp'],r['indicators']['quote'][0]['close']) if v and v>0]
        else:
            url='https://fred.stlouisfed.org/graph/fredgraph.csv?id='+key
            rows=csv.reader(remote(url).splitlines())
            if next(rows)[1]!=key:raise ValueError('unexpected CSV')
            pairs=[(d,float(x)) for d,x in rows if x not in ('','.')]
        values=sorted({dt.date.fromisoformat(d).isoformat():round(x,5) for d,x in pairs if math.isfinite(x) and d<=dt.date.today().isoformat()}.items())[-65:]
        if len(values)<2:raise ValueError('insufficient records')
        return key,values
    except Exception as e:
        print('TREND missing',key,str(e)[:95])
        return key,None

def update(dated_twse):
    old=read(DEST) if DEST.exists() else {}
    funds=old.get('funds',{})
    root=DATA/'index-etf'
    for day in read(root/'indexes'/'0050.json')['dates']:
        try:
            dt.date.fromisoformat(day)
            doc=read(root/'history'/'0050'/(day+'.json'))
            if doc['date']!=day or doc['etf']!='0050' or not doc['verified'] or doc['kind']!='actual_portfolio':continue
            h={r['code']:[r['name'],r['weight']] for r in doc['holdings']}
            if len(h)!=len(doc['holdings']) or not 45<=len(h)<=55 or not all(0<=x[1]<=100 for x in h.values()) or not 85<=sum(x[1] for x in h.values())<=103:continue
            funds[day]={'stocks':h,'source':doc.get('source','')}
        except Exception as e:print('TREND skipped',day,str(e)[:90])
    if not funds:raise ValueError('no holdings')
    codes={'0050'}|{k for f in funds.values() for k in f['stocks']}
    archive=old.get('closes',{})
    def save(day,items):
        prices={x['code']:x['close'] for x in items if x.get('market')=='TWSE' and x.get('date')==day and x['code'] in codes and x.get('close') and 0<x['close']<1e6}
        if len(prices)>=40:archive[day]={**archive.get(day,{}),**prices}
    latest=read(DATA/'market'/'latest.json')
    save(latest['markets']['TWSE']['date'],latest['items'])
    sessions=[d for d,_ in read(DATA/'history'/'taiex.json')['rows']][-400:]
    started=time.monotonic()
    failures=0
    for day in reversed(sessions[-280:]):
        if day in archive:continue
        if time.monotonic()-started>205 or failures>=4:break
        time.sleep(1.1)
        try:
            items,_=dated_twse(dt.date.fromisoformat(day))
            save(day,items)
            failures=0 if day in archive else failures+1
        except Exception as e:
            print('TREND price gap',day,str(e)[:110])
            failures+=1
    print('TREND holdings',len(funds),'price sessions',len(archive))
    macro=old.get('macro',{})
    keys='Y:^SOX Y:NQ=F Y:TSM Y:NVDA Y:^IXIC Y:^GSPC Y:^VIX Y:CL=F Y:TWD=X Y:TLT Y:DX-Y.NYB DGS10 DGS2 CPIAUCSL CPILFESL PAYEMS UNRATE UNEMPLOY ICSA PCEPI FEDFUNDS GDPC1 M2SL DEXTAUS DCOILWTICO VIXCLS NASDAQCOM SP500'.split()
    with ThreadPoolExecutor(max_workers=3) as pool:
        for key,values in pool.map(indicator,keys):
            if values and (not macro.get(key) or values[-1][0]>=macro[key][-1][0]):macro[key]=values
    print('TREND series',sorted(macro))
    out=dict(schema=1,generatedAt=dt.datetime.now(dt.timezone.utc).isoformat(),funds=funds,closes=archive,macro=macro)
    tmp=DEST.with_suffix('.tmp')
    tmp.write_text(json.dumps(out,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
    tmp.replace(DEST)
