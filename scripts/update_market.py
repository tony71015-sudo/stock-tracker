#!/usr/bin/env python3
"""Trade Compass v1.4 official after-close price and day-trading snapshot updater.
No private portfolio or credentials are transmitted. Only official TWSE / TPEx open data.
Fail closed for invalid/missing columns; old validated market snapshot may be retained.
"""
from __future__ import annotations
import datetime as dt
import json
import logging
import re
import urllib.request
import time
import urllib.error
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
DEST=ROOT/'data'/'market'/'latest.json'
LOG=logging.getLogger('market')
HEADERS={'User-Agent':'Mozilla/5.0 (compatible; TradeCompass/1.4; public data research)','Accept':'application/json,text/plain,*/*'}
SOURCES={
 'twse':'https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL',
 'tpex':'https://www.tpex.org.tw/openapi/v1/tpex_mainboard_daily_close_quotes',
 'tpex_alt':'https://www.tpex.org.tw/openapi/v1/tpex_mainboard_quotes',
 'twse_daytrade':'https://www.twse.com.tw/exchangeReport/TWTB4U?response=json&date={date}&selectType=All',
 'tpex_daytrade':'https://www.tpex.org.tw/openapi/v1/tpex_intraday_trading_statistics',
}

def fetch_json(url, attempts=4):
    """Retry incomplete OTC responses, never persist malformed/truncated JSON.

    2026-11 observed TPEx JSONDecodeError: Unterminated string around byte 4.8M.
    This is an invalid upstream payload, not a Python encoding fix.
    """
    failures=[]
    for attempt in range(attempts):
        try:
            request=urllib.request.Request(
                url, headers={**HEADERS, 'Accept-Encoding':'identity',
                              'Cache-Control':'no-cache', 'Pragma':'no-cache'})
            with urllib.request.urlopen(request,timeout=60) as resp:
                if resp.status != 200:raise ValueError('HTTP '+str(resp.status))
                blob=resp.read(30_000_001)
                if len(blob)>30_000_000:raise ValueError('JSON exceeds 30MB safety limit')
                expected=resp.headers.get('Content-Length')
                if expected and expected.isdigit() and len(blob)<int(expected):
                    raise ValueError(f'truncated HTTP body: {len(blob)}/{expected} bytes')
                if b'<' in blob[:50]:raise ValueError('API returned HTML instead of JSON')
                data=json.loads(blob.decode('utf-8-sig'))
                if not isinstance(data,(dict,list)):
                    raise ValueError('JSON root must be array or object')
                return data
        except (ValueError,UnicodeError,TimeoutError,OSError,urllib.error.URLError) as e:
            failures.append(f'attempt {attempt+1}: {type(e).__name__}: {str(e)[:150]}')
            if attempt+1<attempts:time.sleep(min(1.5*(attempt+1),5))
    raise ValueError('official API unavailable after retry: '+' | '.join(failures))


def num(v,integer=False):
    if v is None or isinstance(v,bool): return None
    s=str(v).replace(',','').replace('＋','+').replace('－','-').strip()
    if s in ('','--','—','-','N/A','除權息','X'): return None
    if not re.fullmatch(r'[+-]?(?:\d+(?:\.\d*)?|\.\d+)',s): return None
    x=float(s)
    if not (-1e16<x<1e16): return None
    if integer and x!=int(x): return None
    return int(x) if integer else x

def iso(v):
    s=str(v or '').strip().replace('.','/').replace('-','/')
    if re.fullmatch(r'\d{7}',s): y=int(s[:3])+1911;m=int(s[3:5]);d=int(s[5:])
    elif re.fullmatch(r'\d{8}',s):y=int(s[:4]);m=int(s[4:6]);d=int(s[6:])
    elif re.fullmatch(r'\d{2,4}/\d{1,2}/\d{1,2}',s):
        y,m,d=map(int,s.split('/')); y+=1911 if y<1911 else 0
    else: return None
    try:return dt.date(y,m,d).isoformat()
    except ValueError:return None

def get(row,*keys):
    for k in keys:
        if k in row and row[k] not in ('',None):return row[k]
    return None

def parse_twse(items):
    if not isinstance(items,list):raise ValueError('TWSE STOCK_DAY_ALL expected list')
    output=[]
    for x in items:
        if not isinstance(x,dict):continue
        code=str(get(x,'Code','證券代號') or '').strip().upper()
        date=iso(get(x,'Date','日期'))
        if not re.fullmatch('[0-9A-Z]{4,8}',code) or not date:continue
        op=num(get(x,'OpeningPrice','開盤價'));hi=num(get(x,'HighestPrice','最高價'))
        lo=num(get(x,'LowestPrice','最低價'));cl=num(get(x,'ClosingPrice','收盤價'))
        vol=num(get(x,'TradeVolume','成交股數'),True)
        # Some securities have a valid official closing price while opening/high/low
        # are absent or no intraday trades occurred. Keep a close-only observation;
        # never fabricate missing OHLC or volume figures.
        if cl is None or cl<=0 or (vol is not None and vol<0):continue
        if any(v is not None and v<=0 for v in (op,hi,lo)):continue
        if None not in (op,hi,lo) and not (lo<=op<=hi):continue
        if None not in (lo,hi) and not (lo<=cl<=hi):continue
        output.append(dict(market='TWSE',date=date,code=code,name=str(get(x,'Name','證券名稱') or code).strip(),open=op,high=hi,low=lo,close=cl,volumeShares=vol,tradeValue=num(get(x,'TradingValue','TradingAmount','TradeValue','成交金額'),True),daytradeShares=None))
    if len(output)<100:raise ValueError('TWSE returned too few validated records')
    return output

def parse_tpex(items):
    if not isinstance(items,list):raise ValueError('TPEx daily quotes expected list')
    output=[]
    for x in items:
        if not isinstance(x,dict):continue
        code=str(get(x,'SecuritiesCompanyCode','SecuritiesCode','Code','代號','證券代號') or '').strip().upper()
        date=iso(get(x,'Date','日期','資料日期'))
        if not re.fullmatch('[0-9A-Z]{4,8}',code) or not date:continue
        op=num(get(x,'OpeningPrice','Open','開盤'));hi=num(get(x,'HighestPrice','High','最高'))
        lo=num(get(x,'LowestPrice','Low','最低'));cl=num(get(x,'Close','ClosePrice','ClosingPrice','收盤'))
        vol=num(get(x,'TradingShares','TradeVolume','TradingVolume','TradeShares','成交股數'),True)
        # Some securities have a valid official closing price while opening/high/low
        # are absent or no intraday trades occurred. Keep a close-only observation;
        # never fabricate missing OHLC or volume figures.
        if cl is None or cl<=0 or (vol is not None and vol<0):continue
        if any(v is not None and v<=0 for v in (op,hi,lo)):continue
        if None not in (op,hi,lo) and not (lo<=op<=hi):continue
        if None not in (lo,hi) and not (lo<=cl<=hi):continue
        output.append(dict(market='TPEX',date=date,code=code,name=str(get(x,'CompanyName','SecuritiesName','Name','名稱') or code).strip(),open=op,high=hi,low=lo,close=cl,volumeShares=vol,tradeValue=num(get(x,'TradingValue','TradingAmount','TradeValue','成交金額'),True),daytradeShares=None))
    if len(output)<100:raise ValueError('TPEx returned too few validated records (field schema may have changed)')
    return output

def parse_daytrade(payload):
    """Extract only when a table explicitly identifies its symbol and daytrade volume columns.
    No silent reliance on positional columns; if unavailable UI shows '--'.
    """
    tables=[]
    if isinstance(payload,list) and payload and isinstance(payload[0],dict):
        for x in payload:
            code=str(get(x,'Code','SecuritiesCode','代號','證券代號') or '').strip()
            value=get(x,'DayTradingVolume','DayTradeVolume','當日沖銷交易成交股數','當沖成交股數')
            if code and num(value,True) is not None:tables.append((code,num(value,True)))
        return dict(tables)
    if not isinstance(payload,dict):return {}
    block=payload.get('tables') or [payload]
    for t in block:
        fields=t.get('fields') or []
        rows=t.get('data') or []
        if not fields or not rows:continue
        low=[str(v).replace('\n','').replace(' ','') for v in fields]
        try:code_idx=next(i for i,x in enumerate(low) if x in ('證券代號','股票代號','代號'))
        except StopIteration:continue
        try:vol_idx=next(i for i,x in enumerate(low) if ('當日沖銷' in x or '當沖' in x) and ('成交股數' in x or '交易股數' in x))
        except StopIteration:continue
        for row in rows:
            if not isinstance(row,list) or max(code_idx,vol_idx)>=len(row):continue
            code=str(row[code_idx]).strip();n=num(row[vol_idx],True)
            if re.fullmatch('[0-9A-Z]{4,8}',code) and n is not None and n>=0:tables.append((code,n))
    return dict(tables)

def fetch_twse_rwd_latest(today=None):
    """Same-day TWSE official RWD fallback when the OpenAPI snapshot lags.

    The RWD report has a fields header and positional rows. Require explicit
    column names and validate each record using the existing price rules.
    """
    today = today or dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).date()
    url = ('https://www.twse.com.tw/rwd/zh/afterTrading/STOCK_DAY_ALL'
           '?response=json&date=' + today.strftime('%Y%m%d'))
    payload = fetch_json(url, attempts=2)
    if not isinstance(payload, dict) or payload.get('stat') != 'OK':
        raise ValueError('TWSE RWD report not ready')
    fields = payload.get('fields')
    rows = payload.get('data')
    if not isinstance(fields, list) or not isinstance(rows, list):
        raise ValueError('TWSE RWD missing fields/data')
    names = [str(x).replace(' ', '').replace('\\n', '') for x in fields]
    def index(*options):
        for option in options:
            for i, name in enumerate(names):
                if option in name:
                    return i
        raise ValueError('TWSE RWD missing required column: ' + '/'.join(options))
    indices = {
        'code': index('證券代號'),
        'name': index('證券名稱'),
        'open': index('開盤價'),
        'high': index('最高價'),
        'low': index('最低價'),
        'close': index('收盤價'),
        'volume': index('成交股數'),
        'value': index('成交金額'),
    }
    # Prefer response date, never silently label old data as today.
    report_date = iso(payload.get('date'))
    if not report_date:
        raise ValueError('TWSE RWD report date missing or invalid')
    normalized = []
    for row in rows:
        if not isinstance(row, list) or len(row) <= max(indices.values()):
            continue
        normalized.append({
            'Code': row[indices['code']], 'Name': row[indices['name']],
            'Date': report_date,
            'OpeningPrice': row[indices['open']],
            'HighestPrice': row[indices['high']],
            'LowestPrice': row[indices['low']],
            'ClosingPrice': row[indices['close']],
            'TradeVolume': row[indices['volume']],
            'TradeValue': row[indices['value']],
        })
    return parse_twse(normalized)


def choose_date(rows):
    counts={}
    for row in rows:counts[row['date']]=counts.get(row['date'],0)+1
    return max(counts,key=counts.get)

def dated_twse(day):
    stamp = day.strftime('%Y%m%d')
    url = 'https://www.twse.com.tw/rwd/zh/afterTrading/MI_INDEX?response=json&type=ALLBUT0999&date=' + stamp
    report = fetch_json(url, attempts=2)
    if report.get('date') != stamp:
        raise ValueError('TWSE report date mismatch')
    for table in report.get('tables', []):
        fields = table.get('fields', [])
        if {'證券代號', '收盤價', '成交股數'}.issubset(fields):
            rows = [dict(zip(fields, row), Date=stamp) for row in table['data']]
            return parse_twse(rows), url
    raise ValueError('No daily closing price table')

def update():
    old={}
    if DEST.exists():
        try: old=json.loads(DEST.read_text('utf8'))
        except (ValueError,OSError):pass
    old_items={m:[x for x in old.get('items',[]) if x.get('market')==m] for m in ('TWSE','TPEX')}
    items=[];dates={};warnings=[];status={}
    for m,parser in [('TWSE',parse_twse),('TPEX',parse_tpex)]:
        try:
            try:
                records=parser(fetch_json(SOURCES[m.lower()]))
            except Exception as first_error:
                if m!='TPEX':raise
                # Official TPEx secondary endpoint; accept only if parser validates
                # the same schema/row count. Never substitute another report kind.
                try:
                    records=parser(fetch_json(SOURCES['tpex_alt'],attempts=2))
                    warnings.append('TPEX primary API unavailable; official alternative used: '+str(first_error)[:160])
                except Exception as second_error:
                    raise ValueError('primary: '+str(first_error)[:220]+'; secondary: '+str(second_error)[:220])
            source = SOURCES[m.lower()]
            if m == 'TWSE':
                now = dt.datetime.now(dt.timezone(dt.timedelta(hours=8)))
                target = now.date() if now.hour >= 14 else now.date() - dt.timedelta(days=1)
                for offset in range(8):
                    day = target - dt.timedelta(days=offset)
                    if day.isoformat() <= choose_date(records):
                        break
                    if day.weekday() >= 5:
                        continue
                    try:
                        candidate, candidate_url = dated_twse(day)
                        if len(candidate) >= 0.65 * max(len(records), len(old_items[m])):
                            records, source = candidate, candidate_url
                            break
                    except (ValueError, OSError) as error:
                        LOG.info('TWSE daily report %s: %s', day, error)
            d=choose_date(records)
            if m == 'TWSE':
                # OpenAPI can lag behind the official same-day afterTrading report.
                # Never replace a newer validated snapshot with an older fallback.
                try:
                    alternative=fetch_twse_rwd_latest()
                    alt_date=choose_date(alternative)
                    if alt_date > d:
                        records=alternative
                        d=alt_date
                        warnings.append('TWSE: newer official RWD closing report used instead of lagging OpenAPI')
                except Exception as fallback_error:
                    warnings.append('TWSE: same-day RWD fallback unavailable ('+str(fallback_error)[:120]+')')
            records=[x for x in records if x['date']==d]
            records=list({r['code']:r for r in records}.values())
            # A sudden loss of most symbols often means the official schema changed.
            # Do not replace a previously complete quote universe with partial data.
            previous_count=len(old_items[m])
            if previous_count>=100 and len(records)<previous_count*0.65:
                raise ValueError(f'Incomplete {m} universe: {len(records)} vs previous {previous_count}; old snapshot retained')
            if d>dt.date.today().isoformat():raise ValueError('Unexpected future date: '+d)
            # Prevent backward rollback if an official API is delayed.
            prev=old.get('markets',{}).get(m,{}).get('date')
            retained = bool(prev and d<prev and old_items[m])
            if retained:
                warnings.append(f'{m}: API date {d} is older than published {prev}, retained previous validated snapshot')
                records=old_items[m];d=prev
            dates[m]=d
            if m=='TWSE':
                url=SOURCES['twse_daytrade'].format(date=d.replace('-',''))
            else:url=SOURCES['tpex_daytrade']
            try:
                daytrade=parse_daytrade(fetch_json(url))
                for x in records:
                    amt=daytrade.get(x['code'])
                    if amt is not None and x['volumeShares'] is not None and 0<=amt<=x['volumeShares']:
                        x['daytradeShares']=amt
                if not daytrade:warnings.append(m+': official day-trading volume columns not validated; displaying N/A')
            except Exception as e:warnings.append(m+': day-trading API unavailable ('+str(e)[:100]+')')
            items+=records;status[m]={'date':d,'count':len(records),'source':source,
                'priceFetchedAt':old.get('markets',{}).get(m,{}).get('priceFetchedAt') if retained else dt.datetime.now(dt.timezone.utc).isoformat(),
                'retained':retained}
        except Exception as e:
            warnings.append(f'{m}: unable to refresh: {e}')
            items+=old_items[m]
            status[m]=old.get('markets',{}).get(m,{'date':None,'count':0,'source':SOURCES[m.lower()]})
            status[m]={**status[m], 'retained':True}
    obj={'schema':1,'generatedAt':dt.datetime.now(dt.timezone.utc).isoformat(),'markets':status,'items':items,'warnings':warnings,'sources':SOURCES}
    DEST.parent.mkdir(parents=True,exist_ok=True)
    # Atomic replace prevents interrupted GitHub runner writes from publishing half a JSON string.
    tmp=DEST.with_suffix('.json.tmp')
    tmp.write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
    with tmp.open('rb') as handle:json.load(handle)
    tmp.replace(DEST)
    print('Market snapshot:',len(items),'rows','TWSE',status['TWSE'].get('date'), 'count',status['TWSE'].get('count'), 'TPEX',status['TPEX'].get('date'), 'count',status['TPEX'].get('count'))
    for w in warnings:print('WARNING',w)
    return bool(items)

if __name__=='__main__':
    logging.basicConfig(level=logging.INFO)
    if not update():raise SystemExit('No validated stock market data; retaining empty placeholder')

    import os
    if os.getenv('GITHUB_WORKFLOW') == 'Refresh market snapshot after updater changes':
        raise SystemExit(0)
    try:
        import watch11
        watch11.update()
    except Exception:
        LOG.exception('V1.1 observation refresh failed')
    try:
        import trend0050
        trend0050.update(dated_twse)
    except Exception:
        LOG.exception('Trend archive refresh failed; previous archive retained')
