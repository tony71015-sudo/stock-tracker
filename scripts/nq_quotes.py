"""Intraday reference prices. Publish separately from the daily backtest."""
import datetime as dt
import json,math,sys,time,urllib.request
from urllib.parse import quote
from pathlib import Path

def read(sym):
    url='https://query1.finance.yahoo.com/v8/finance/chart/'+quote(sym)+'?range=1d&interval=5m'
    with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0 (compatible; TradeCompass research)'}),timeout=12) as r:
        chart=json.load(r)['chart']['result'][0]
    meta=chart['meta']
    assert meta['symbol']==sym
    data={int(t):round(p,4) for t,p in zip(chart['timestamp'],chart['indicators']['quote'][0]['close']) if p and math.isfinite(p) and p>0 and t<=time.time()+30}
    last=meta.get('regularMarketTime',0)
    val=meta.get('regularMarketPrice')
    if last>=max(data,default=0) and val and math.isfinite(val) and val>0 and 0<last<=time.time()+30:
        data[last]=round(val,4)
    if not data or time.time()-max(data)>7*86400:raise ValueError('no recent quote')
    prev=meta.get('previousClose') or meta.get('chartPreviousClose')
    if not prev or not math.isfinite(prev) or prev<=0:raise ValueError('missing reference')
    print(sym,len(data),dt.datetime.fromtimestamp(max(data),dt.timezone.utc),data[max(data)],prev)
    return {'points':sorted(data.items()),'prev':prev}

if __name__=='__main__':
    out=Path(sys.argv[1])
    old=json.loads(out.read_text()) if out.exists() else {}
    updated=0
    for key,sym in [('NQ','NQ=F'),('TAIEX','^TWII'),('0050','0050.TW')]:
        try:
            item=read(sym)
            if key not in old or item['points'][-1][0]>=old[key]['points'][-1][0]:
                old[key]=item
                updated+=1
        except Exception as err:print('Missing',key,str(err)[:100])
    if not updated:raise SystemExit('No updates')
    out.write_text(json.dumps(old,separators=(',',':'),allow_nan=False)+'\n')
