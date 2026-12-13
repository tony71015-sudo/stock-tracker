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
def update():
    obj=read(FILE) if FILE.exists() else dict(schema=1)
    dates=[d for d,v in read(DATA/'history'/'taiex.json')['rows']]
    last=dates[-1];stamp=last.replace('-','')
    feeds=obj.setdefault('series',{})
    def put(k,d,v):
        if v is not None and d<=dt.date.today().isoformat():feeds.setdefault(k,{})[d]=v
    def task(pair):
        k,url=pair
        try:
            if k.startswith('fx'):
                for d,v in yahoo(pair).items():put(k,d,v)
                print('WATCH fx',k,len(feeds[k]));return
            s=get(url)
            if k=='cbc':
                for row in Tables(s).rows:
                    if len(row)==2 and re.fullmatch(r'20\d\d/\d\d/\d\d',row[0]) and 10<(num(row[1]) or 0)<60:put(k,day(row[0]),num(row[1]))
                print('WATCH cbc',len(feeds.get(k,{})));return
            if k=='api':
                print('WATCH api',[(p,v['get'].get('summary','')) for p,v in json.loads(s)['paths'].items() if re.search('vix|contractsdate|ratio|DailyMarketReportFut|三大法人|波動率',p+v['get'].get('summary',''),re.I)][:32]);return
            if s.strip().startswith(('[','{')):
                data=json.loads(s)
                if isinstance(data,list):print('WATCH',k,str(data[:1])[:800])
                else:
                    print('WATCH',k,list(data)[:30],str(data)[:280])
                    for t in data.get('tables',[]):print('FIELDS',k,t.get('title'),str(t.get('fields'))[:190],str(t.get('data',[])[:1])[:180])
            else:print('WATCH',k,str(Tables(s).rows[:5])[:520] if '<html' in s.lower() else s[:190].replace('\n',' '))
        except Exception as e:print('WATCH missing',k,str(e)[:95])
    ta='https://openapi.taifex.com.tw/v1/'
    tw='https://www.twse.com.tw/rwd/zh/'
    q='?response=json&date='+stamp
    urls={'fxKRW':'KRW=X','fxJPY':'JPY=X','fxCNY':'CNY=X','fxDXY':'DX-Y.NYB','fxTW':'TWD=X','fxOTC':'^TWOII',
          'cbc':'https://www.cbc.gov.tw/tw/lp-645-1-1-400.html',
          'api':'https://openapi.taifex.com.tw/swagger.json',
          'fut':ta+'futContractsDate','pc':ta+'PutCallRatio','tx':ta+'DailyMarketReportFut',
          'pcWeb':'https://www.taifex.com.tw/cht/3/pcRatio',
          'futWeb':'https://www.taifex.com.tw/cht/3/futContractsDate?queryDate='+last.replace('-','/'),
          'vix':'https://www.taifex.com.tw/cht/3/vixMinNew',
          'borrow':tw+'marginTrading/TWT93U'+q+'&selectType=ALL',
          'margin':tw+'marginTrading/MI_MARGN'+q+'&selectType=ALL',
          'mi':tw+'afterTrading/MI_INDEX'+q+'&type=ALLBUT0999',
          't86':tw+'fund/T86'+q+'&selectType=ALLBUT0999',
          'nav':'https://www.twse.com.tw/rwd/zh/ETF/etfDaily'+q,
          'twfund':'https://www.twse.com.tw/etfReport/ETF_FUND?response=json&stockNo=0050',
          'yuanta':'https://www.yuantaetfs.com/product/detail/0050/ratio',
          'tdcc':'https://opendata.tdcc.com.tw/getOD.ashx?id=1-5',
          'marketCap':'https://openapi.twse.com.tw/v1/exchangeReport/MI_INDEX',
          'fundinfo':'https://www.twse.com.tw/etfReport/ETFRank?response=json',
          'etfnav':'https://openapi.twse.com.tw/v1/ETF/etfDaily'}
    with ThreadPoolExecutor(max_workers=4) as pool:list(pool.map(task,urls.items()))
    obj['generatedAt']=dt.datetime.now(dt.timezone.utc).isoformat()
    FILE.write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
