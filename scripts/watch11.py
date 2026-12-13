"""V1.1 observations only. Keep individual feed gaps separate from the V1 score."""
import datetime as dt, json, re, urllib.request, csv, io, html, math, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote
from zoneinfo import ZoneInfo
from html.parser import HTMLParser

DATA=Path(__file__).resolve().parents[1]/'data'
FILE=DATA/'market'/'watch11.json'
def read(p):
    return json.loads(p.read_text('utf8'))
def get(url):
    r=urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0 (compatible; TradeCompass market data)','Accept':'*/*'})
    with urllib.request.urlopen(r,timeout=12) as f:raw=f.read(16000000)
    try:return raw.decode('utf-8-sig')
    except UnicodeDecodeError:return raw.decode('cp950','replace')
def num(x):
    try:
        n=float(str(x).replace(',','').replace('%','').strip())
        return n if math.isfinite(n) else None
    except ValueError:return None
def day(x):
    s=re.sub(r'\D','',str(x))[:8]
    if len(s)==7:s=str(1911+int(s[:3]))+s[3:]
    return dt.date.fromisoformat(s).isoformat()
class Tables(HTMLParser):
    def __init__(self,text):
        super().__init__();self.rows=[];self.row=[];self.cell='';self.feed(text)
    def handle_starttag(self,t,a):
        if t=='tr':self.row=[]
        if t in ('th','td'):self.cell=''
    def handle_endtag(self,t):
        if t in ('td','th'):self.row.append(re.sub(r'\s+','',self.cell))
        if t=='tr' and self.row:self.rows.append(self.row)
    def handle_data(self,d):self.cell+=d
def yahoo(pair):
    code,sym=pair
    url='https://query1.finance.yahoo.com/v8/finance/chart/'+quote(sym)+'?range=2y&interval=1d'
    r=json.loads(get(url))['chart']['result'][0]
    if r['meta']['symbol']!=sym:raise ValueError('symbol mismatch')
    tz=ZoneInfo(r['meta']['exchangeTimezoneName'])
    return {dt.datetime.fromtimestamp(t,tz).date().isoformat():round(x,6) for t,x in zip(r['timestamp'],r['indicators']['quote'][0]['close']) if x and 0<x<1e8}

def breadth(obj,dates,put):
    """Roll forward compact daily close vectors; require complete observation windows."""
    folder=DATA/'market'/'breadth'
    folder.mkdir(parents=True,exist_ok=True)
    market=read(DATA/'market'/'latest.json')
    d=market['markets']['TWSE']['date']
    names=obj.setdefault('industry',{})
    try:
        for row in json.loads(get('https://openapi.twse.com.tw/v1/opendata/t187ap03_L')):
            c=row.get('公司代號','')
            if re.fullmatch('[1-9][0-9]{3}',c):names[c]=str(row['產業別']).zfill(2)
    except Exception as e:print('Industry codes:',str(e)[:80])
    def record(d,rows):
        shares={x['code']:x['close'] for x in rows if x['market']=='TWSE' and x['date']==d and re.fullmatch('[1-9][0-9]{3}',x['code']) and x.get('close')}
        if len(shares)<700:return False
        (folder/(d+'.json')).write_text(json.dumps(shares,separators=(',',':')),'utf8')
        trades=[x for x in rows if x['market']=='TWSE' and x['date']==d and x.get('tradeValue') is not None]
        values=[0,0,0,0]
        for x in trades:
            k=names.get(x['code'])
            if not k:continue
            values[0 if k in ('24','25','26','27','28','29','30','31') else 1 if k=='17' else 2]+=x['tradeValue']
        if sum(values)>0:put('sectors',d,values[:3])
        return True
    record(d,market['items'])
    import update_market
    start=time.monotonic()
    # Stagger requests and keep at most two historical reports in flight.
    pending=[]
    def collect(future,x):
        try:
            items,_=future.result()
            return record(x,items)
        except Exception as e:
            print('WATCH Breadth backfill',x,str(e)[:80])
            return False
    with ThreadPoolExecutor(max_workers=2) as pool:
        for x in reversed(dates[-275:]):
            if (folder/(x+'.json')).exists():continue
            if time.monotonic()-start>315:break
            if len(pending)>=2 and not collect(*pending.pop(0)):break
            time.sleep(1.25)
            pending.append((pool.submit(update_market.dated_twse,dt.date.fromisoformat(x)),x))
        for task in pending:collect(*task)
    allrows=[read(folder/(x+'.json')) if (folder/(x+'.json')).exists() else {} for x in dates[-295:]]
    for j in range(1,min(42,len(allrows)-1)):
        data=allrows[-j]
        if not data:continue
        day=dates[-j]
        result={}
        for n in (20,60,240,252):
            window=allrows[len(allrows)-j+1-n:len(allrows)-j+1]
            if len(window)!=n or not all(window):continue
            codes=set.intersection(*(set(r) for r in window))
            if not codes:continue
            if n==252:
                result['extremes']=[sum(data[c]==fn(row[c] for row in window) for c in codes) for fn in (max,min)]+[len(codes)]
            else:result[str(n)]=[sum(data[c]*n>sum(row[c] for row in window) for c in codes),len(codes)]
        if result:put('breadth',day,result)

def margin(obj,dates,put):
    root=DATA/'margin'
    ratios={}
    for p in (root/'ratios').glob('*.json'):
        try:
            for d,r,cost in read(p)[-45:]:
                if r>0 and cost>0:ratios.setdefault(d,{})[p.stem]=[r,cost]
        except Exception:continue
    for d in dates[-260:]:
        f=root/(d+'.json')
        if not f.exists():continue
        row=read(f)
        put('cash',d,row['market'])
        if d not in dates[-42:]:continue
        stocks=row['stocks']
        put('stockMargin',d,{c:x[4]-x[3] for c,x in stocks.items() if c in obj['codes']})
        weights=[(r,cost*stocks[c][4]) for c,(r,cost) in ratios.get(d,{}).items() if c in stocks and stocks[c][4]>0 and re.fullmatch('[1-9][0-9]{3}',c)]
        if len(weights)>500:put('maint',d,[round(sum(r*w for r,w in weights)/sum(w for r,w in weights),2),len(weights)])

def update():
    obj=read(FILE) if FILE.exists() else dict(schema=1)
    dates=[d for d,v in read(DATA/'history'/'taiex.json')['rows']]
    last=dates[-1];stamp=last.replace('-','')
    feeds=obj.setdefault('series',{})
    def put(k,d,v):
        if v is not None and d<=dt.date.today().isoformat():feeds.setdefault(k,{})[d]=v
    obj['codes']=sorted({c for f in read(DATA/'market'/'trend0050.json')['funds'].values() for c in f['stocks']})
    hist=read(DATA/'institutional'/'history-twse.json')
    for code in obj['codes']:
        for j,foreign,*_ in hist['series'].get(code,[]):
            if isinstance(foreign,int):feeds.setdefault('stockForeign',{}).setdefault(hist['dates'][j],{})[code]=foreign
    margin(obj,dates,put)
    ta='https://openapi.taifex.com.tw/v1/'
    tw='https://www.twse.com.tw/rwd/zh/'
    def parse(k,s):
        if k=='pc':
            for row in Tables(s).rows:
                if len(row)==7 and row[0].startswith('20'):
                    dt0=dt.date(*map(int,row[0].split('/'))).isoformat()
                    if num(row[3]) and num(row[6]):put('pc',dt0,[num(row[3]),num(row[6])])
        if k=='tx':
            for row in sorted(json.loads(s),key=lambda r:r['ContractMonth(Week)'],reverse=True):
                m=row['ContractMonth(Week)']
                if row['Contract']=='TX' and row['TradingSession']=='一般' and re.fullmatch(r'\d{6}',m) and num(row['Last']):put('tx',day(row['Date']),[m,num(row['Last'])])
        if k=='weight':
            match=re.search(r'資料日期[：:\s]*(20\d\d/\d\d/\d\d)',re.sub('<[^>]*>','',s))
            for row in Tables(s).rows:
                if len(row)>=4 and row[1]=='2330' and match:put('weight',day(match[1]),num(row[3]))
            print('WATCH weight',feeds.get('weight'))
        if k=='tdcc':
            rows=[x for x in csv.reader(io.StringIO(s)) if len(x)>4 and x[1].strip()=='0050']
            if rows and rows[-1][2]=='17':put('owners',day(rows[-1][0]),[int(rows[-1][3]),int(rows[-1][4])])
            print('WATCH tdcc',rows[-1:])
        if k.startswith('cbc'):
            rows=Tables(s).rows

            for x in rows:
                for j,v in enumerate(x[:-1]):
                    if re.fullmatch(r'20\d\d[/-]\d\d[/-]\d\d',v) and 10<(num(x[j+1]) or 0)<60:put('cbc',day(v),num(x[j+1]))
        if k.startswith('vix'):
            print('WATCH VIX end',repr(s.strip().splitlines()[-1][:120]))
            for line in s.splitlines()[2:]:
                row=line.strip().split()
                if len(row)<3 or not re.fullmatch(r'20\d\d[/-]?\d\d[/-]?\d\d',row[0]):continue
                # Last tick per session, using the closing 1-minute average if available.
                v=num(row[3]) if len(row)>3 else None
                if not v:v=num(row[2])
                if v and 0<v<200:put('vix',day(row[0]),v)
        if k=='mis':
            for entry in json.loads(s).get('a1',[]):
                for x in entry.get('msgArray',[]):
                    if x['a']!='0050' or x['j']<'13:30:00':continue
                    shares,price,estimated=map(num,(x['c'],x['e'],x['f']))
                    if shares and estimated and price and abs((price/estimated-1)*100-num(x['g']))<.03:
                        put('fund',day(x['i']),[int(shares),round(shares*estimated),estimated,price])
        if k.startswith('tpex'):
            js=json.loads(s)
            print('WATCH OTC data',str(js)[:280])
            for t in js.get('tables',[]):
                fields=t.get('fields',[])
                for j,col in enumerate(fields):
                    if '收盤' in col or col=='收市':
                        for x in t.get('data',[]):
                            if num(x[j]) and num(x[j])>0:put('fxOTC',day(x[0]),num(x[j]))
                        break
        if k=='futapi':
            for row in json.loads(s):
                sym={'臺股期貨':'TX','小型臺指期貨':'MTX'}.get(row['ContractCode'])
                who={'外資':'foreign','外資及陸資':'foreign','投信':'trust','自營商':'dealer'}.get(row['Item'])
                if not sym or not who:continue
                l,b,n=[int(row['OpenInterest('+a+')']) for a in ('Long','Short','Net')]
                if l>=0 and b>=0 and l-b==n:
                    feeds.setdefault('positions',{}).setdefault(day(row['Date']),{}).setdefault(sym,{})[who]=[l,b]
    def task(pair):
        k,url=pair
        try:
            if k.startswith('fx'):
                for d,v in yahoo(pair).items():put(k,d,v)
            else:parse(k,get(url))
        except Exception as e:print('WATCH missing',k,str(e)[:110])
    urls={'fxKRW':'KRW=X','fxJPY':'JPY=X','fxCNY':'CNY=X','fxDXY':'DX-Y.NYB',
          'fxTW':'TWD=X','pc':'https://www.taifex.com.tw/cht/3/pcRatio',
          'tx':ta+'DailyMarketReportFut','futapi':ta+'MarketDataOfMajorInstitutionalTradersDetailsOfFuturesContractsBytheDate',
          'weight':'https://www.taifex.com.tw/cht/2/weightedPropertion',
          'tdcc':'https://opendata.tdcc.com.tw/getOD.ashx?id=1-5',
          'mis':'https://mis.twse.com.tw/stock/data/all_etf.txt',
          'tpex':'https://www.tpex.org.tw/www/zh-tw/indexInfo/inx?response=json&date='+last.replace('-','/')}
    for month in sorted(set(d[:7].replace('-','') for d in dates[-46:])):
        if month!=last[:7].replace('-',''):
            urls['tpex'+month]='https://www.tpex.org.tw/www/zh-tw/indexInfo/inx?response=json&date='+month[:4]+'/'+month[4:]+'/01'
        urls['vix'+month]='https://www.taifex.com.tw/file/taifex/Dailydownload/vix/log2data/'+month+'new.txt'
    # Published Friday market values, NT dollars. Never substitute a prior value as exact.
    put('cap','2026-12-11',120704014000000)
    put('cap','2026-12-04',134261701000000)
    for p in range(1,8 if len(feeds.get('cbc',{}))<260 else 2):urls['cbc'+str(p)]=f'https://www.cbc.gov.tw/tw/lp-645-1-{p}-60.html'
    with ThreadPoolExecutor(max_workers=3) as pool:list(pool.map(task,urls.items()))
    def positions(d):
        s=get('https://www.taifex.com.tw/cht/3/futContractsDate?queryDate='+d.replace('-','/'))
        rows=Tables(s).rows

        if '日期'+d.replace('-','/') not in re.sub(r'\s+','',re.sub('<[^>]*>','',s)):return
        result={};symbol=None
        for a in rows:
            if len(a)==15:
                symbol={'臺股期貨':'TX','小型臺指期貨':'MTX','小型臺指':'MTX','小型台指期貨':'MTX'}.get(a[1])
            if not symbol or len(a)<13:continue
            who={'外資':'foreign','外資及陸資':'foreign','投信':'trust','自營商':'dealer'}.get(a[-13])
            if who:
                l,b,n=[int(v.replace(',','')) for v in a[-6::2]]
                if l>=0 and b>=0 and l-b==n:result.setdefault(symbol,{})[who]=[l,b]
        if result.get('TX',{}).get('foreign'):put('positions',d,result)
    def reports(d):
        q='?response=json&date='+d.replace('-','')
        def report(path,extra):
            r=json.loads(get(tw+path+q+extra))
            if r.get('stat')!='OK' or day(r['date'])!=d:raise ValueError('bad date')
            return r
        if d not in feeds.get('totalAmount',{}):
            a=report('afterTrading/MI_INDEX','&type=ALLBUT0999')
            for t in a['tables']:
                if '成交統計' in t.get('fields',[]):

                    for x in t['data']:
                        if x[0].startswith('總計'):put('totalAmount',d,num(x[1]))
                if '股票' in t.get('fields',[]) and '整體市場' in t['fields']:
                    up,dn,flat=[list(map(int,re.findall(r'\d+',x[2].replace(',','')))) for x in t['data'][:3]]
                    put('counts',d,[up[0],dn[0],flat[0],up[1],dn[1]])
        if d in dates[-23:]:
            time.sleep(.6)
            if d not in feeds.get('units',{}):
                r=report('marginTrading/MI_MARGN','&selectType=ALL')['tables'][0]['data']
                if '融資' in r[0][0] and '融券' in r[1][0]:put('units',d,[num(r[0][1]),num(r[0][2]),num(r[0][5]),num(r[1][5])])
            time.sleep(.6)
            if d not in feeds.get('borrow',{}):
                r=report('marginTrading/TWT93U','&selectType=ALL')
                if r['fields'][12]=='當日餘額' and len(r['data'])>700:put('borrow',d,sum(num(x[12]) for x in r['data'] if re.fullmatch('[0-9A-Z]{4,8}',x[0].strip())))
    def backfill(fn):
        started=time.monotonic()
        for d in reversed(dates[-23:]):
            if time.monotonic()-started>85:break
            if fn==reports and all(d in feeds.get(key,{}) for key in ('totalAmount','units','borrow','counts')):continue
            if fn==positions and len(feeds.get('positions',{}).get(d,{}).get('TX',{}))==3 and len(feeds.get('positions',{}).get(d,{}).get('MTX',{}))==3:continue
            try:fn(d)
            except Exception as e:print('WATCH gap',d,fn.__name__,str(e)[:85])
            time.sleep(1)
    with ThreadPoolExecutor(max_workers=2) as pool:list(pool.map(backfill,[positions,reports]))
    try:breadth(obj,dates,put)
    except Exception as e:print('WATCH breadth',str(e)[:90])
    print('WATCH result',{k:len(v) for k,v in feeds.items()})
    obj['generatedAt']=dt.datetime.now(dt.timezone.utc).isoformat()
    FILE.write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
