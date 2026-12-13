/* Trade Compass v1.4. Public official after-close OHLCV + optional verified daytrade and institution report. */
(function(){'use strict';
const state={status:'idle',market:null,inst:null,error:'',code:'2330',term:'',scope:'ALL',show:'search'};
const esc=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const fmt=(x,d=0)=>x==null?'—':Number(x).toLocaleString('zh-TW',{minimumFractionDigits:d,maximumFractionDigits:d});
const note=(date)=>date?esc(date):'尚無資料';
const safeNum=x=>x==null?'—':(Number(x)>0?'+':'')+fmt(x);
const COMMON_STOCKS={'6070':{code:'6770',name:'力積電'},'力積電':{code:'6770',name:'力積電'},'台達電':{code:'2308',name:'台達電'}};
const S={twse:'https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL',tpex:'https://www.tpex.org.tw/openapi/v1/tpex_mainboard_daily_close_quotes'};
function refresh(){if(window.TradeCompassBridge?.isPage?.('stockSearch')||window.TradeCompassBridge?.isPage?.('activeETF'))window.TradeCompassBridge.render();}
async function getJson(file){const r=await fetch(file+'?cache='+Date.now(),{cache:'no-store'});if(!r.ok)throw Error(`${file}: HTTP ${r.status}`);return r.json();}
function validate(m){if(!m||m.schema!==1||!Array.isArray(m.items))throw Error('盤後行情資料結構不相容');for(const x of m.items){if(!x.code||!['TWSE','TPEX'].includes(x.market)||typeof x.close!=='number'||!x.date)throw Error('盤後行情資料格式錯誤');}}
async function load(force=false){if(!force&&state.status!=='idle')return;
 state.status='loading';state.error='';refresh();
 try{const [m,i]=await Promise.allSettled([getJson('https://raw.githubusercontent.com/tony71015-sudo/stock-tracker/main/data/market/latest.json').catch(()=>getJson('data/market/latest.json')),getJson('data/institutional/latest.json')]);
  if(m.status==='rejected')throw m.reason;validate(m.value);state.market=m.value;
  if(i.status==='fulfilled'&&i.value?.schema===1)state.inst=i.value;
  state.status='ready';}
 catch(e){state.status='error';state.error=String(e.message||e);}
 refresh();}
function listings(){return state.market?.items||[];}
function normalizeQuery(x){return String(x||'').trim().toUpperCase().replace(/\.(?:TW|TWO)$/,'').replace(/\s+/g,'');}
function find(code){
 const key=normalizeQuery(code);if(!key)return null;
 const all=listings();
 const byCode=all.filter(x=>normalizeQuery(x.code)===key);
 const byName=byCode.length?[]:all.filter(x=>normalizeQuery(x.name)===key);
 return [...byCode,...byName].sort((a,b)=>String(b.date).localeCompare(String(a.date)))[0]||null;
}
function suggestions(query){const k=normalizeQuery(query);if(!k)return [];
 return listings().filter(x=>normalizeQuery(x.code).includes(k)||normalizeQuery(x.name).includes(k)).slice(0,20);
}
function instItem(row){if(!row||!state.inst?.marketData)return null;
 const market=state.inst.marketData[row.market];if(!market)return null;
 const found=market.entries?.find(x=>x[0]===row.code);if(!found)return null;
 return {date:market.date,foreign:found[2],trust:found[3],dealer:found[4],total:found[7]};}
function quoteOverview(q){const it=instItem(q),rate=q?.volumeShares&&q.daytradeShares!=null?q.daytradeShares/q.volumeShares*100:null;
 return `<div class="tc-statgrid">${[['開盤價',fmt(q.open,2)],['最高價',fmt(q.high,2)],['最低價',fmt(q.low,2)],['收盤價',fmt(q.close,2)]].map(([label,value])=>`<div class="panel tc-stat"><small>${label}</small><b>${value}</b></div>`).join('')}</div>
 <section class="panel tc-pad"><div class="tc-section-head"><h2 class="panel-title">每日行情與當沖</h2><span class="tc-badge">${q.market==='TWSE'?'上市':'上櫃'}｜${note(q.date)}（盤後）</span></div>
 <div class="table-wrap"><table class="data-table"><thead><tr><th>成交股數</th><th>成交張數（換算）</th><th>成交金額</th><th>當沖成交股數</th><th>當沖量占比</th></tr></thead><tbody><tr><td>${fmt(q.volumeShares)} 股</td><td>${q.volumeShares==null?'—':fmt(q.volumeShares/1000,2)} 張</td><td>${fmt(q.tradeValue)} 元</td><td>${fmt(q.daytradeShares)} ${q.daytradeShares==null?'':'股'}</td><td>${rate==null?'—':fmt(rate,2)+'%'}</td></tr></tbody></table></div>
 <p class="tc-note">當沖成交股數為官方報表口徑，與一般成交量的占比僅供參考。如果官方資料欄位無法驗證，顯示「—」，不會使用推算值冒充官方紀錄。</p></section>
 <section class="panel tc-pad"><h2 class="panel-title">三大法人買賣超</h2><p class="panel-sub">法人資料日期：${note(it?.date)}；單位為股。${it&&it.date!==q.date?' ⚠ 法人與行情的日期不同，不可視為同日訊號。':''}</p>
 <div class="table-wrap"><table class="data-table"><thead><tr><th>外資</th><th>投信</th><th>自營商（含避險）</th><th>法人合計</th></tr></thead><tbody><tr>${[it?.foreign,it?.trust,it?.dealer,it?.total].map(x=>`<td class="${x>0?'positive':x<0?'negative':''}">${safeNum(x)}</td>`).join('')}</tr></tbody></table></div><p class="tc-note">詳細 5／10／20／60 日趨勢可至「三大法人籌碼」查詢。與持股參考價、未實現損益不同步更新。</p></section>`;
}
function html(){if(state.status==='idle')queueMicrotask(()=>load());
 const q=find(state.code);let content=`<div class="head"><div><div class="eyebrow">OFFICIAL AFTER-HOURS MARKET</div><h1>昨日收盤價行情查詢</h1><p class="subtitle">上市／上櫃・最近已公布交易日的開高低收・成交量・當沖・三大法人買賣超（非即時報價）</p></div><div class="actions"><button class="btn" data-market-refresh>↻ 讀取已發布資料</button></div></div>`;
 content+=`<div class="notice-banner"><b>此處「昨日」指最近已公布的交易日，遇週末、休市或官方資料延遲時可能早於昨天；並非即時報價。</b> 本頁從 GitHub Pages 公開快照讀取官方盤後資料，可能延遲。上市／上櫃各自保留資料日期；股價不會自動寫入你的個人持股成本或停損線。</div>`;
 content+=`<section class="panel tc-pad"><div class="tc-searchbar"><label for="marketCode">股票代號／名稱</label><input class="field" id="marketCode" placeholder="例如 2330、台積電、0050、6770、2308" value="${esc(state.code)}"><button class="btn primary" data-market-find>查詢股票</button><button class="btn" data-market-holdings>我的持股</button></div><div class="tc-flex" style="margin-top:14px">${Object.entries(state.market?.markets||{}).map(([m,x])=>`<span class="tc-badge">${m==='TWSE'?'上市':'上櫃'}：${note(x.date)}｜${fmt(x.count)} 檔</span>`).join('')}<span class="fine">更新：${state.market?.generatedAt?new Date(state.market.generatedAt).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}):'尚未更新'}｜實際有效 ${fmt(listings().length)} 檔（當日無成交或無完整價格者不列入）</span></div></section>`;
 if(state.status==='loading')return content+`<section class="panel tc-pad">讀取公開資料中…</section>`;
 if(state.status==='error')return content+`<section class="panel tc-pad tc-empty">無法讀取行情：${esc(state.error)}。請檢查 Pages 是否完整部署 data/market/latest.json。</section>`;
 if(!listings().length)return content+`<section class="panel tc-pad tc-empty"><b>官方行情尚未初始化。</b> 請在 GitHub Actions 執行「更新三大法人並發布網站」工作流程。本站不會塞入虛構股價。</section>`;
 if(state.market.warnings?.length)content+=`<div class="tc-empty" style="margin-bottom:15px">⚠ ${state.market.warnings.slice(0,3).map(esc).join('；')}</div>`;
 if(!q){const options=suggestions(state.code);const hint=COMMON_STOCKS[normalizeQuery(state.code)];
   content+=`<section class="panel tc-pad"><b>找不到完全符合 ${esc(state.code)} 的證券</b><p class="tc-note">試試下列搜尋結果，或確認該證券當日有成交及已收錄於官方盤後資料。</p>${hint?`<p class="tc-note">${esc(state.code)==='6070'?'提醒：力積電股票代號是 6770，不是 6070。':'常用代號：'} <button class="btn sm" data-market-code="${hint.code}">查詢 ${hint.code} ${hint.name}</button></p>`:''}${options.map(x=>`<button class="btn sm" data-market-code="${esc(x.code)}">${esc(x.code)} ${esc(x.name)}</button>`).join(' ')}</section>`;}
 else{content+=`<section class="panel tc-pad"><div class="tc-section-head"><h2 class="panel-title">${esc(q.name)} <span class="chip">${esc(q.code)}</span></h2><span class="tc-badge">${esc(q.date)} 收盤資料</span></div><div class="tc-flex"><span class="fine">交易所：${q.market==='TWSE'?'臺灣證券交易所':'證券櫃買中心'}</span><button class="btn sm" data-market-to-inst="${esc(q.code)}">看法人歷史趨勢 →</button></div></section>`+quoteOverview(q);}
 content+=`<section class="panel tc-pad tc-sources">資料來源：<a href="${S.twse}" target="_blank" rel="noopener noreferrer">TWSE 上市股票盤後資料</a>／<a href="${S.tpex}" target="_blank" rel="noopener noreferrer">TPEx 上櫃股票盤後資料</a>；三大法人由原有籌碼模組提供；當沖缺值不另行推估。用於查詢，不提供委託下單。</section>`;
 return content;
}
document.addEventListener('click',e=>{const p=e.target.closest('[data-market-refresh],[data-market-find],[data-market-code],[data-market-to-inst],[data-market-holdings]');if(!p)return;
 if(p.hasAttribute('data-market-refresh')){state.status='idle';load(true);}
 else if(p.hasAttribute('data-market-find')){state.code=document.querySelector('#marketCode')?.value.trim()||'2330';refresh();}
 else if(p.dataset.marketCode){state.code=p.dataset.marketCode;refresh();}
 else if(p.dataset.marketToInst){window.TradeCompassBridge?.navigate?.('institutions');window.TradeCompassInstitutional?.selectCode(p.dataset.marketToInst);window.TradeCompassBridge?.render?.();}
 else if(p.hasAttribute('data-market-holdings')){const xs=window.TradeCompassBridge?.getHoldings?.()||[];if(!xs.length)return alert('尚無持股紀錄');state.code=xs[0].symbol;refresh();}
});
document.addEventListener('keydown',e=>{if(e.target.id==='marketCode'&&e.key==='Enter'){e.preventDefault();state.code=e.target.value.trim();refresh();}});
window.TradeCompassMarket={html,load,find,instItem,quoteOverview,get status(){return state.status},get market(){return state.market},select(code){state.code=code;refresh();}};
})();


// 0050 and TAIEX trend research. The rule sees only closes available at the observation date.
(()=>{
'use strict';
const groups={
 '晶圓代工':'2330 2303','IC 設計':'2454 3443','封裝測試':'2449 3711','記憶體':'2344 2408','電源管理':'2301 2308','伺服器與組裝':'2317 2382 3231 6669','散熱':'3017 3653','滑軌':'2059','網通':'2345','電腦與工控':'2357 2395','測試設備':'2360 7769','PCB':'2368 4958','載板':'3037 8046','電子材料':'1303 2383','被動元件':'2327','連接元件':'3665','光學':'3008','電信':'2412 3045 4904','金融':'2880 2881 2882 2883 2884 2885 2886 2887 2890 2891 2892 5880','生技':'6446','食品':'1216','航運':'2603','石化':'6505'
};
const tags={'2330':'先進製程、CoWoS','2303':'成熟製程','1303':'玻纖布、多角化','2383':'銅箔基板','3037':'ABF、PCB','8046':'ABF','3653':'均熱片','3711':'先進封裝','3443':'ASIC','2059':'伺服器滑軌'};
const sector=c=>Object.keys(groups).find(k=>groups[k].split(' ').includes(c))||'待分類';
const rules=[['短期',5,1],['中期',60,5],['長期',125,10]];
const S={status:'idle',end:'',base:'',filter:'全部',order:'weight',subject:'TAIEX',h:0,check:''};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ok=Number.isFinite,fmt=n=>ok(n)?n.toLocaleString('zh-TW',{minimumFractionDigits:2,maximumFractionDigits:2}):'—';
const sign=(n,u='%')=>ok(n)?(n>0?'+':'')+fmt(n)+u:'—';
const change=(a,b)=>a>0&&b>0?100*(b/a-1):null;
const tone=n=>n>0?'up':n<0?'dn':'';
const flag=(n,t)=>!ok(n)?null:n>t?1:n< -t?-1:0;
const label=v=>v===null?'不足':v>0?'偏多':v<0?'偏空':'中立';
const badge=v=>`<span class="tr-chip ${v===null?'na':v===0?'flat':tone(v)}">${label(v)}</span>`;
const opts=(pairs,val)=>pairs.map(([v,t])=>`<option value="${esc(v)}" ${String(v)===String(val)?'selected':''}>${esc(t)}</option>`).join('');
const sel=(id,title,pairs,val)=>`<label>${title}<select class="field" data-tr-field="${id}">${opts(pairs,val)}</select></label>`;
const dates=a=>a.map(d=>[d,d]);
const redraw=()=>{if(window.TradeCompassBridge?.isPage('trend0050'))window.TradeCompassBridge.render()};
const day=d=>/^\d{4}-\d\d-\d\d$/.test(d);
async function read(file){
 const r=await fetch('data/'+file+'.json?v='+Date.now(),{cache:'no-store'});
 if(!r.ok)throw Error(file+' HTTP '+r.status);
 return r.json();
}
async function load(){
 S.status='loading';
 try{
 const [archive,index,etf,flow]=await Promise.all([read('market/trend0050'),read('history/taiex'),read('index-etf/prices/0050').catch(()=>null),read('institutional/market-flow').catch(()=>null)]);
 if(index.index!=='TAIEX'||archive.schema!==1)throw Error('資料格式有誤');
 const calendar=index.rows.filter(([d,v])=>day(d)&&v>0).map(r=>r[0]).sort();
 const funds=Object.keys(archive.funds).filter(day).sort().reverse();
 const priceDays=calendar.filter(d=>archive.closes[d]).reverse();
 const ends=priceDays.filter(d=>d>=funds.at(-1)&&d>priceDays.at(-1));
 if(!ends.length)throw Error('可比較的持股與收盤日期不足');
 // Quarantine breaks without inferring an adjustment ratio from the price.
 const breaks={};
 for(let j=1;j<calendar.length;j++){
   const d=calendar[j],prior=archive.closes[calendar[j-1]];
   if(!prior||!archive.closes[d])continue;
   for(const [c,p] of Object.entries(archive.closes[d])){
     if(prior[c]>0 && Math.abs(p/prior[c]-1)>0.20)(breaks[c]??=[]).push(d);
   }
 }
 if(archive.closes['2026-09-02'])breaks['6669']=[...new Set([...(breaks['6669']||[]),'2026-09-02'])];
 Object.assign(S,{breaks,archive,calendar,funds,priceDays,ends,index:Object.fromEntries(index.rows),flow:Object.fromEntries((flow?.records||[]).map(r=>[r.date,r.actors])),etf:Object.fromEntries((etf?.rows||[]).map(([d,p])=>[d,d<'2025-06-18'?p/4:p])),end:ends[0],base:priceDays.find(d=>d<ends[0]),check:'',filter:'全部',status:'ready'});
 }catch(e){S.status='error';S.error=e.message}
 redraw();
}
function price(c,d){return c==='TAIEX'?S.index[d]:c==='0050'?S.etf[d]:S.archive.closes[d]?.[c]}
function broken(c,a,b){return c!=="0050"&&S.breaks[c]?.some(d=>a<d&&d<=b)}
function delta(c,i,n){return broken(c,S.calendar[i-n],S.calendar[i])?null:change(price(c,S.calendar[i-n]),price(c,S.calendar[i]))}
function signals(code,i){return rules.map(([,n,t])=>flag(delta(code,i,n),t))}
function overview(i){
 const value=S.index[S.end],daily=delta('TAIEX',i,1),flow=S.flow[S.end],votes=signals('TAIEX',i);
 const advice=['對照外資買賣超與上漲家數，檢查賣壓是否集中在權值股。','檢查利率、匯率與企業財測是否同向變化。','回看企業獲利與產業集中度，確認長期假設是否改變。'];
 const majority=votes.includes(null)?'資料不足':votes.every(v=>v===votes[0])?'三期一致'+label(votes[0]):'不同週期走勢分歧';
 const cards=rules.map(([title,n,t],k)=>{
 const x=delta('TAIEX',i,n),y=delta('0050',i,n);
 return `<section><div class="tr-row"><b>${title} · ${n} 交易日</b>${badge(votes[k])}</div><strong class="${tone(x)}">${sign(x)}</strong>
 <div>加權指數自 ${S.calendar[i-n]||'—'} 起</div>
 <p>${x==null?'缺少起訖收盤':x>t?'漲幅高於 +'+t+'%':x< -t?'跌幅超過 '+t+'%':'落在 ±'+t+'% 中立區'}。同期 0050 ${sign(y)}。</p>
 <small>${advice[k]}</small></section>`;
 }).join('');
 return `<div class="tr-cards">${cards}</div><section class="tr-panel"><h2>綜合判斷 · ${majority}</h2>
 <p>${S.end} 加權收盤 <b>${fmt(value)}</b>（${sign(daily)}）。${flow?'上市法人合計 '+sign(flow.total.net/1e8,' 億元')+'，外資 '+sign(flow.foreign.net/1e8,' 億元')+'。':'當日法人資料不足。'}短、中、長期依序為 ${votes.map(label).join('、')}。</p>
 <b>觀察方針</b>　${votes.includes(null)?'等待缺漏資料補齊。':votes[0]<0&&votes[2]>0?'長期價格仍偏多，短線回檔。先檢視產業跌幅是否擴散。':votes[2]<0?'半年價格動能偏弱，先檢視持股集中度及可承受風險。':votes[0]>0?'觀察反彈是否涵蓋多數成分股，並核對營收與獲利。':'比對法人與權值股，留意走勢是否持續。'}
 <p class="tr-note">燈號只衡量過去價格動能。綠色偏多、黃色中立、紅色偏空、灰色資料不足。門檻為初版假設，未納入即時新聞或事後修訂的經濟數據。</p></section>`;
}
function composition(i){
 const fday=S.funds.find(d=>d<=S.end),fund=S.archive.funds[fday],latest=S.priceDays[0];
 const stocks=Object.entries(fund.stocks).map(([c,[name,w]])=>{
 const a=price(c,S.base),b=price(c,S.end);
 return {c,name,w,group:sector(c),a,b,gap:broken(c,S.base,S.end),ret:broken(c,S.base,S.end)?null:change(a,b),last:price(c,latest),votes:signals(c,i)};
 });
 const sectors=[...new Set(stocks.map(r=>r.group))].map(group=>{
 const rows=stocks.filter(r=>r.group===group),w=rows.reduce((v,r)=>v+r.w,0);
 const calc=fn=>rows.every(r=>ok(fn(r)))&&w?rows.reduce((v,r)=>v+fn(r)*r.w,0)/w:null;
 return {group,w,n:rows.length,ret:calc(r=>r.ret),votes:rules.map(([,n,t])=>flag(calc(r=>delta(r.c,i,n)),t))};
 }).sort((a,b)=>b.w-a.w);
 const valid=stocks.filter(r=>ok(r.ret)),pos=valid.filter(r=>r.ret>0).length,neg=valid.filter(r=>r.ret<0).length;
 const display=stocks.filter(r=>S.filter==='全部'||r.group===S.filter).sort((a,b)=>S.order==='weight'?b.w-a.w:S.order==='code'?a.c.localeCompare(b.c):a.ret==null?1:b.ret==null?-1:(a.ret-b.ret)*(S.order==='high'?-1:1));
 const voteCells=row=>row.votes.map(v=>'<td>'+badge(v)+'</td>').join('');
 const link=String(fund.source).startsWith('https://')?`<a href="${esc(fund.source)}" target="_blank" rel="noopener noreferrer">持股來源</a>`:'持股檔';
 return `<section class="tr-panel"><div class="tr-row"><h2>0050 產業分布</h2><b>同期 0050　${sign(change(price('0050',S.base),price('0050',S.end)))}</b></div>
 <p>${link} · ${fday}，共 ${stocks.length} 檔。區間上漲 ${pos}、下跌 ${neg}、持平 ${valid.length-pos-neg}、缺值 ${stocks.length-valid.length}。</p>
 <p class="tr-note">採查詢日當天或之前最近一次持股。以該期權重回看成分股價格變動，非歷史基金績效。每檔只計入一個主產業，標籤可能跨業。產業內缺任一價格即不估整組報酬。</p>
 <div class="tr-scroll"><table><thead><tr><th>主產業</th><th>檔數</th><th>權重</th><th>區間漲跌</th><th>短期</th><th>中期</th><th>長期</th></tr></thead><tbody>${sectors.map(r=>`<tr><td><button data-tr-group="${esc(r.group)}">${esc(r.group)}</button></td><td>${r.n}</td><td>${fmt(r.w)}%</td><td class="${tone(r.ret)}">${sign(r.ret)}</td>${voteCells(r)}</tr>`).join('')}</tbody></table></div></section>
 <section class="tr-panel" id="tr-stocks"><h2>0050 成分股 · 兩日比價</h2>
 <div class="tr-controls">${sel('filter','主產業',dates(['全部',...sectors.map(r=>r.group)]),S.filter)}${sel('order','排列方式',[['weight','權重優先'],['high','漲幅優先'],['low','跌幅優先'],['code','股票代號']],S.order)}</div>
 <p class="tr-note">點股票名稱可回測。現價採 ${latest} 最新收盤（元），非盤中報價。個股使用原始收盤，除息、減資、分割可能影響價差。跨緯穎 2026/09/02 除權或單日原始價差超過 20% 的個股區間，不算漲跌、燈號和回測。最新價僅供參照，不參與歷史判斷。</p>
 <div class="tr-scroll"><table><thead><tr><th>個股／主產業</th><th>現價<br>${latest.slice(5)}</th><th>查詢收盤<br>${S.end.slice(5)}</th><th>比較收盤<br>${S.base.slice(5)}</th><th>漲跌元</th><th>區間漲跌幅</th><th>單日漲跌幅</th><th>權重</th><th>短期</th><th>中期</th><th>長期</th></tr></thead>
 <tbody>${display.map(r=>`<tr><td><button data-tr-stock="${esc(r.c)}">${esc(r.c+' '+r.name)}</button><small>${esc(r.group)} ${esc(tags[r.c])}</small></td><td>${fmt(r.last)}</td><td>${fmt(r.b)}</td><td>${fmt(r.a)}</td><td class="${tone(r.ret)}">${sign(r.ret==null?null:r.b-r.a,'')}</td><td class="${tone(r.ret)}"><b>${r.gap?'跨除權或異常價差':sign(r.ret)}</b></td><td>${sign(delta(r.c,i,1))}</td><td>${fmt(r.w)}%</td>${voteCells(r)}</tr>`).join('')}</tbody></table></div></section>`;
}

function review(i){
 const codes=Object.entries(S.archive.funds[S.funds.find(d=>d<=S.end)].stocks);
 const choices=[['TAIEX','加權指數'],['0050','0050 元大台灣50'],...codes.map(([k,v])=>[k,k+' '+v[0]])];
 if(!choices.some(([k])=>k===S.subject))S.subject='TAIEX';
 const c=S.subject,[title,n,t]=rules[S.h],cal=S.calendar;
 const inputs=[];
 for(let j=i;j>=Math.max(n,i-1260);j--){
  const v=delta(c,j,n);
  if(ok(v))inputs.push(j);
 }
 const test=j=>{
 const d=cal[j],later=cal[j+n],v=delta(c,j,n),p=price(c,d),pred=flag(v,t),future=j+n<=i?price(c,later):null,actual=broken(c,d,later)?null:change(p,future);
 const low=p*(1-t/100),high=p*(1+t/100);
 return {d,v,p,pred,actual,later,future,low,high,hit:ok(actual)?pred===flag(actual,t):null};
 };
 const samples=inputs.filter(j=>j+n<=i&&(i-j)%n===0).map(test).filter(x=>x.hit!==null);
 const total=samples.length,correct=samples.filter(x=>x.hit).length,baseline=samples.filter(x=>flag(x.actual,t)===1).length;
 const selected=inputs.find(j=>cal[j]===S.check)??inputs.find(j=>j+n<=i&&price(c,cal[j+n]))??inputs[0];
 const a=selected==null?null:test(selected);
 const score=total?fmt(100*correct/total)+'%':'—';
 const benchmark=total?fmt(100*baseline/total)+'%':'—';
 return `<section class="tr-panel" id="tr-review"><h2>回推驗證 · 原先的方向符合嗎？</h2>
 <div class="tr-controls">${sel('subject','驗證標的',choices,c)}${sel('h','預設規則',rules.map(([s,k,b],j)=>[j,s+' '+k+' 日 ±'+b+'%']),S.h)}
 ${inputs.length?sel('check','當時判斷日',inputs.map(j=>[cal[j],cal[j]]),a.d):''}</div>
 <p>以判斷日前 ${n} 個交易日到當日收盤的漲跌幅為依據。超過 +${t}% 判偏多，低於 −${t}% 判偏空，其餘中立。假設未來 ${n} 個交易日延續相同區間，期末以相同門檻驗證。</p>
 ${a?`<div class="tr-cards"><section><small>${a.d} · 當時收盤 ${fmt(a.p)}</small><p>過去 ${n} 日 ${sign(a.v)}</p>${badge(a.pred)} 預設方向</section>
 <section><small>按當時價格換算的驗證條件</small><strong>${a.pred>0?'高於 '+fmt(a.high):a.pred<0?'低於 '+fmt(a.low):fmt(a.low)+' ～ '+fmt(a.high)}</strong><small>門檻按原值計算，非合理價估值</small></section>
 <section><small>${a.later&&selected+n<=i?a.later+' · 期末收盤 '+fmt(a.future):'尚未到期'}</small><strong>${a.hit==null?(selected+n>i?'待驗證':'缺價或異常價差'):a.hit?'符合':'未符合'}</strong><small>實際變化 ${sign(a.actual)}</small></section></div>`:'<p>目前價格歷史不足以產生此週期的判斷。</p>'}
 <p><b>歷史符合率 ${score}</b>（${correct}／${total}） · 每次都判偏多的符合率 ${benchmark}。 ${!total?'尚無完整樣本。':total<30?'樣本少於 30，僅作紀錄。':correct>baseline?'本段樣本高於基準，仍需後續驗證。':'本段樣本未勝過固定偏多。'}</p>
 <p class="tr-note">以查詢日為截止，向前最多 1,260 個交易日，每 ${n} 日取一筆不重疊樣本，缺價或異常價差略過。單次選日與統計抽樣可不同。這是以現在設定重建的歷史模擬，非當時留存的預測。0050 已調整 2025 年分割，未計股息和成本。歷史符合率不代表未來上漲機率。個股以查詢日名單選取，可能有存續偏差。</p></section>`;
}
const macroList=[
 ['費城半導體','Y:^SOX'],['小那期貨','Y:NQ=F'],['台積電 ADR','Y:TSM'],['NVIDIA','Y:NVDA'],['那斯達克','Y:^IXIC','NASDAQCOM'],['S&P 500','Y:^GSPC','SP500'],['VIX','Y:^VIX','VIXCLS'],['WTI 原油','Y:CL=F','DCOILWTICO'],['美元兌台幣','Y:TWD=X','DEXTAUS'],['美元指數','Y:DX-Y.NYB'],['長天期美債 ETF','Y:TLT'],
 ['美債 2 年殖利率','DGS2'],['美債 10 年殖利率','DGS10'],['聯邦基金利率','FEDFUNDS'],['美國 CPI','CPIAUCSL'],['核心 CPI','CPILFESL'],['美國 PCE 物價','PCEPI'],['非農就業（千人）','PAYEMS'],['失業率','UNRATE'],['失業人數（千人）','UNEMPLOY'],['初領失業金（人）','ICSA'],['實質 GDP','GDPC1'],['美國 M2','M2SL']
];
function macro(){
 const m=S.archive.macro;
 const cpi=S.archive.twCpi||{'2026-11':2.53},month=Object.keys(cpi).sort().at(-1);
 const rows=macroList.map(([name,k,alt])=>{
 const key=[k,alt].filter(x=>m[x]).sort((a,b)=>m[b].at(-1)[0].localeCompare(m[a].at(-1)[0]))[0];
 if(!key)return `<tr><td>${name}</td><td colspan="4">尚未取得</td></tr>`;
 const series=m[key], [d,v]=series.at(-1),prev=series.at(-2)[1],diff=v-prev;
 const rate=['DGS2','DGS10','FEDFUNDS','UNRATE'].includes(key),jobs=['PAYEMS','UNEMPLOY','ICSA'].includes(key);
 const bls={CPIAUCSL:'CUSR0000SA0',CPILFESL:'CUSR0000SA0L1E',PAYEMS:'CES0000000001',UNRATE:'LNS14000000',UNEMPLOY:'LNS13000000'};
 const gap=bls[key]&&new Date(d)-new Date(series.at(-2)[0])>32*86400000;
 const link=bls[key]?'https://data.bls.gov/timeseries/'+bls[key]:key.startsWith('DGS')?'https://home.treasury.gov/resource-center/data-chart-center/interest-rates':key.startsWith('Y:')?'https://finance.yahoo.com/quote/'+encodeURIComponent(key.slice(2))+'/':'https://fred.stlouisfed.org/series/'+key;
 const year=['CPIAUCSL','CPILFESL','PCEPI','M2SL','GDPC1'].includes(key)?change(series.find(([date])=>date===String(Number(d.slice(0,4))-1)+d.slice(4))?.[1],v):null;
 return `<tr><td><a href="${link}" target="_blank" rel="noopener noreferrer">${name}</a></td><td>${esc(d)}</td><td>${fmt(v)}${rate?'%':''}</td><td>${gap?'前月缺值':rate?sign(diff,' 百分點'):jobs?sign(diff,''):sign(change(prev,v))}</td><td>${sign(year)}</td></tr>`;
 }).join('');
 return `<section class="tr-panel"><h2>全球市場與總經 · 最新觀測值</h2><p class="tr-note">此區固定顯示最新取得的觀測值，不隨歷史日期回切，也不參與回測。月、季資料日期代表統計期，非公布日。市場報價可能延遲，點擊名稱可查來源。美元兌台幣上升代表台幣貶值。</p>
 <div class="tr-scroll"><table><thead><tr><th>指標</th><th>觀測日期</th><th>數值</th><th>較前一期</th><th>年增率</th></tr></thead><tbody><tr><td><a target="_blank" rel="noopener noreferrer" href="https://www.stat.gov.tw/">台灣 CPI 年增率</a></td><td>${esc(month)}</td><td>—</td><td>—</td><td>${sign(cpi[month])}</td></tr>${rows}</tbody></table></div></section>`;
}
function html(){
 const heading='<div class="head"><div><div class="eyebrow">MARKET OUTLOOK ／ 0050</div><h1>市場趨勢與 0050 產業分析</h1></div><button class="btn" data-tr-reload>重新讀取</button></div>';
 if(S.status==='idle')load();
 if(S.status!=='ready')return heading+'<section class="panel tc-pad">'+(S.status==='error'?'無法載入分析資料 · '+esc(S.error):'正在核對交易日與持股…')+'</section>';
 const i=S.calendar.indexOf(S.end);
 return heading+`<div class="tr-root"><div class="tr-controls">${sel('end','查詢日',dates(S.ends),S.end)}${sel('base','比較日',dates(S.priceDays.filter(d=>d<S.end)),S.base)}
 <button class="btn" data-tr-latest>最新兩期</button><a href="#tr-stocks">成分股</a><a href="#tr-review">回推驗證</a></div>
 ${overview(i)}${composition(i)}${review(i)}${macro()}</div>`;
}
function move(id){document.getElementById(id)?.scrollIntoView({block:'start'})}
document.addEventListener('change',e=>{
 const k=e.target.dataset?.trField;if(!['end','base','filter','order','h','subject','check'].includes(k))return;
 S[k]=k==='h'?Number(e.target.value):e.target.value;
 if(k==='end'){S.base=S.priceDays.find(d=>d<S.end);S.filter='全部'}
 if(['end','subject','h'].includes(k))S.check='';
 redraw();
});
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-tr-stock],[data-tr-group],[data-tr-latest],[data-tr-reload]');if(!el)return;
 if(el.hasAttribute('data-tr-reload')){if(S.status!=='loading'){load();redraw()}return}
 if(el.dataset.trStock){S.subject=el.dataset.trStock;S.check='';redraw();move('tr-review');return}
 if(el.dataset.trGroup){S.filter=el.dataset.trGroup;redraw();move('tr-stocks');return}
 S.end=S.ends[0];S.base=S.priceDays.find(d=>d<S.end);S.filter='全部';S.check='';redraw();
});
window.TradeCompassTrend={html};
if(typeof location!=='undefined' && new URLSearchParams(location.search).get('page')==='trend0050'){
 const open=()=>window.TradeCompassBridge?.navigate('trend0050');
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',open,{once:true});else open();
}
})();

// V1.1 feeds run independently of trend scoring.
