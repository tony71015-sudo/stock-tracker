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
const redraw=()=>{if(window.TradeCompassBridge?.isPage('nqLive')||window.TradeCompassBridge?.isPage('trend0050')){window.TradeCompassBridge.render();if(typeof location!=='undefined'&&['#why','#risk','#nq-test'].includes(location.hash)&&!S.jumped&&S.status==='ready'){S.jumped=true;move(location.hash.slice(1))}}};
const day=d=>/^\d{4}-\d\d-\d\d$/.test(d);
async function read(file){
 const r=await fetch('data/'+file+'.json?v='+Date.now(),{cache:'no-store'});
 if(!r.ok)throw Error(file+' HTTP '+r.status);
 return r.json();
}
async function load(){
 S.status='loading';
 try{
 const [archive,index,etf,flow,watchData]=await Promise.all([read('market/trend0050'),read('history/taiex'),read('index-etf/prices/0050').catch(()=>null),read('institutional/market-flow').catch(()=>null),read('market/watch11').catch(()=>null)]);
 if(index.index!=='TAIEX'||archive.schema!==1)throw Error('資料格式有誤');
 const calendar=index.rows.filter(([d,v])=>day(d)&&v>0).map(r=>r[0]).sort();
 const funds=Object.keys(archive.funds).filter(day).sort().reverse();
 const priceDays=calendar.filter(d=>archive.closes[d]).reverse();
 const ends=priceDays.filter(d=>d>priceDays.at(-1));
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
 Object.assign(S,{watch:watchData?.schema===1?watchData:null,breaks,archive,calendar,funds,priceDays,ends,index:Object.fromEntries(index.rows),flow:Object.fromEntries((flow?.records||[]).map(r=>[r.date,r.actors])),etf:Object.fromEntries((etf?.rows||[]).map(([d,p])=>[d,d<'2025-06-18'?p/4:p])),end:ends[0],base:priceDays.find(d=>d<ends[0]),check:'',filter:'全部',status:'ready'});
 }catch(e){S.status='error';S.error=e.message}
 redraw();
}
function price(c,d){return c==='TAIEX'?S.index[d]:c==='0050'?(S.etf[d]??S.archive.closes[d]?.['0050']):S.archive.closes[d]?.[c]}
function broken(c,a,b){return c!=="0050"&&S.breaks[c]?.some(d=>a<d&&d<=b)}
function delta(c,i,n){return broken(c,S.calendar[i-n],S.calendar[i])?null:change(price(c,S.calendar[i-n]),price(c,S.calendar[i]))}
// Small Nasdaq futures: US session dates strictly earlier than the Taiwan close date.
const nq={target:'TAIEX',span:60,end:'',interval:'15'};
function nqSeries(){
 return (S.archive.macro?.['Y:NQ=F']||[]).filter(([d,v])=>day(d)&&ok(v)&&v>0);
}
function nqPairs(code,end){
 const us=nqSeries(),pairs=[],cal=S.calendar;
 const close=d=>code==='TAIEX'?S.index[d]:S.etf[d]??S.archive.closes[d]?.['0050'];
 let j=-1;
 for(let i=1;i<cal.length&&cal[i]<=end;i++){
  const d=cal[i],prev=cal[i-1];
  while(j+1<us.length&&us[j+1][0]<d)j++;
  if(j<1||us[j][0]<prev)continue;
  const [date,v]=us[j],x=change(us[j-1][1],v),y=change(close(prev),close(d));
  if(!ok(x)||!ok(y))continue;
  pairs.push({date,d,v,x,y,last:close(d),same:!x||!y?null:x*y>0});
 }
 return pairs;
}
function nqReport(){
 if(S.status!=='ready')return '<p>日線資料尚未載入。</p>';
 const end=nq.end||S.calendar.at(-1),all=nqPairs(nq.target,end),a=all.slice(-nq.span),b=a.filter(t=>t.same!==null),n=b.length;
 const name=nq.target==='0050'?'0050':'加權指數';
 const picker=(key,label,entries,val)=>'<label>'+label+'<select class="field" data-nq="'+key+'">'+opts(entries,val)+'</select></label>';
 let html='<div class="tr-row"><h2>小那與下一個台股交易日</h2><a href="?page=nqLive">開啟即時動態 ↗</a></div><div class="tr-controls">'+
 picker('target','驗證標的',[['TAIEX','加權指數'],['0050','0050 元大台灣50']],nq.target)+
 picker('span','最近配對',[20,60,120,250,1250].map(k=>[k,k+' 筆']),nq.span)+
 picker('end','台股截止日',dates(S.calendar.filter(x=>x>=(nqSeries()[0]?.[0]||S.calendar.at(-1))).reverse()),end)+'</div>';
 if(!a.length)return html+'<p>截至所選日期沒有完整配對，請改選日期或重新讀取。</p>';
 const mean=arr=>arr.length?arr.reduce((s,v)=>s+v,0)/arr.length:null;
 const mx=mean(a.map(t=>t.x)),my=mean(a.map(t=>t.y)),sum=fn=>a.reduce((s,t)=>s+fn(t),0);
 const denom=Math.sqrt(sum(t=>(t.x-mx)**2)*sum(t=>(t.y-my)**2));
 const corr=denom&&a.length>=3?sum(t=>(t.x-mx)*(t.y-my))/denom:null;
 const hits=b.filter(t=>t.same).length,base=b.filter(t=>t.y>0).length;
 const ratio=k=>n?fmt(k*100/n)+'%':'—';
 const tile=(k,v,s)=>'<section><b>'+k+'</b><strong>'+v+'</strong><small>'+s+'</small></section>';
 const last=a.at(-1),label=t=>t.same===null?'持平':t.same?'同向':'反向';
 const cond=direction=>{const z=a.filter(t=>t.x*direction>0);return '小那'+(direction>0?'上漲':'下跌')+' '+z.length+' 次，'+name+'平均 '+sign(mean(z.map(t=>t.y)))};
 html+='<p class="nq-lead">最近配對　美國 '+last.date+' 小那 <b>'+sign(last.x)+'</b> → 台灣 '+last.d+' '+name+' <b>'+sign(last.y)+'</b>（'+label(last)+'）</p>'+
 '<div class="tr-cards">'+tile('漲跌同向率',ratio(hits),hits+'／'+n+' 組有方向')+tile('固定看漲基準',ratio(base),'相同樣本中台股上漲占比')+tile('漲跌幅相關係數',fmt(corr),a[0].d+' 至 '+last.d+' · '+a.length+' 組')+'</div>'+
 '<p>'+cond(1)+'。'+cond(-1)+'。</p>'+
 '<p class="tr-note">採 Yahoo Finance 小那連續期貨 NQ=F 的日變動，選前一台股交易日起、當日開盤前最近一個美國交易日。連假只取最後一日，沒有新美盤或缺價則略過。台股採收盤對前收，0050 未計配息。任一方持平不計同向率與基準。換月、休市與時差可能影響比較。'+
 (a.length<nq.span?'可用資料少於選定筆數。':'')+(last.d!==end?'截止日未配對，最近一筆如上。':'')+'歷史同向率無法代表下一次上漲機率，未改動原有燈號。</p>';
 const max=Math.max(.01,...a.flatMap(t=>[Math.abs(t.x),Math.abs(t.y)]));
 const line=k=>a.map((t,j)=>[50+535*j/Math.max(1,a.length-1),91-t[k]*73/max].join(',')).join(' ');
 if(a.length>1)html+='<div class="w11-chart"><b style="color:#3656c5">小那</b>　<b style="color:#00796d">'+name+'</b>　配對日漲跌幅<svg viewBox="0 0 600 196" role="img" aria-label="小那與台股逐日漲跌幅對照"><path stroke="#adbccc" stroke-dasharray="4 4" d="M50 91 H585"/><g font-size="12" fill="#52697b"><text x="0" y="21">'+fmt(max)+'%</text><text x="10" y="95">0%</text><text x="0" y="166">−'+fmt(max)+'%</text><text x="50" y="190">'+a[0].d+'</text><text x="585" y="190" text-anchor="end">'+last.d+'</text></g><g stroke-width="1.8" fill="none"><polyline stroke="#3656c5" points="'+line('x')+'"/><polyline stroke="#00796d" points="'+line('y')+'"/></g></svg></div>';
 return html+'<div class="tr-scroll"><table><thead><tr><th>台股日</th><th>結果</th><th>小那漲跌</th><th>'+name+'漲跌</th><th>美國日</th><th>小那日價</th><th>'+name+'收盤</th></tr></thead><tbody>'+a.reverse().map(t=>'<tr><td>'+t.d+'</td><td>'+label(t)+'</td><td>'+sign(t.x)+'</td><td>'+sign(t.y)+'</td><td>'+t.date+'</td><td>'+fmt(t.v)+'</td><td>'+fmt(t.last)+'</td></tr>').join('')+'</tbody></table></div>';
}
const intraday={data:{},time:'',failed:false,busy:false,timer:0};
const twTime=ms=>new Date(ms+28800000).toISOString().slice(0,19).replace('T',' ');
function mergeTicks(data){
 for(const k of ['NQ','TAIEX','0050']){
  const v=data?.[k];
  if(!ok(v?.prev)||v.prev<=0||!Array.isArray(v.points)||!v.points.length||!v.points.every(([t,p])=>ok(t)&&t>0&&t<Date.now()/1000+60&&ok(p)&&p>0))continue;
  if(v.points.at(-1)[0]>=(intraday.data[k]?.points.at(-1)[0]||0))intraday.data[k]=v;
 }
}
async function refreshTicks(){
 if(intraday.busy||!window.TradeCompassBridge?.isPage('nqLive'))return;
 clearTimeout(intraday.timer);
 intraday.busy=true;
 const ctl=new AbortController(),stop=setTimeout(()=>ctl.abort(),10000);
 try{
  const r=await fetch('https://raw.githubusercontent.com/tony71015-sudo/stock-tracker/nq-quotes/quotes.json?slot='+Math.floor(Date.now()/120000),{cache:'no-store',signal:ctl.signal,credentials:'omit'});
  if(!r.ok)throw Error();
  const data=await r.json();if(!data.NQ)throw Error();
  mergeTicks(data);intraday.failed=false;
 }catch{intraday.failed=true}
 finally{
  clearTimeout(stop);intraday.busy=false;intraday.time=twTime(Date.now()).slice(11);
  const el=document.querySelector('.nq-charts');
  if(el&&window.TradeCompassBridge?.isPage('nqLive')){
   el.innerHTML=nqCharts();
   intraday.timer=setTimeout(refreshTicks,120000);
  }
 }
}
function nqCharts(){
 mergeTicks(S.archive?.intraday);
 const chart=(key,symbol,name)=>{
 const q=intraday.data[key],daily=nq.interval==='D';
 const start='<section><div class="tr-row"><b>'+name+'</b><a target="_blank" rel="noopener noreferrer" href="https://www.tradingview.com/symbols/'+encodeURIComponent(symbol.replace(':','-'))+'/">TradingView ↗</a></div>';
 let pts=[],prev;
 if(daily&&S.status==='ready'){
  pts=key==='NQ'?nqSeries().slice(-60):S.calendar.slice(-60).map(d=>[d,price(key,d)]).filter(x=>ok(x[1]));
  prev=pts.at(-2)?.[1];
 }else if(!daily&&q){
  const bins=new Map();
  for(const [t,p] of q.points)bins.set(Math.floor(t/(60*Number(nq.interval))),[twTime(t*1000),p]);
  pts=[...bins.values()];prev=q.prev;
 }
 if(!pts.length)return start+'<p>'+(intraday.time?'暫無報價，請點上方行情連結。':'讀取報價中…')+'</p></section>';
 const [date,v]=pts.at(-1),ret=change(prev,v),low=Math.min(...pts.map(x=>x[1])),high=Math.max(...pts.map(x=>x[1]));
 const y=n=>high===low?95:24+134*(high-n)/(high-low),x=j=>12+426*j/Math.max(1,pts.length-1);
 const color=ret<0?'#b12d41':'#00796d';
 const tick=t=>daily?t.slice(5):t.slice(11,16);
 const age=daily?0:Math.floor((Date.now()/1000-q.points.at(-1)[0])/60);
 return start+'<div class="nq-price"><strong>'+fmt(v)+'</strong> <b class="'+tone(ret)+'">'+sign(ret)+'</b><small>'+date+(daily?' · 交易日':' · 台北時間 · '+(age>30?'休市或報價較舊':'延遲行情'))+'</small></div>'+
 '<svg role="img" aria-label="'+name+'走勢" viewBox="0 0 450 196"><path stroke="#dee8f0" d="M12 24 H438 M12 91 H438 M12 158 H438"/><polyline fill="none" stroke="'+color+'" stroke-width="2.2" points="'+pts.map((z,j)=>[x(j),y(z[1])].join(',')).join(' ')+'"/><circle cx="'+x(pts.length-1)+'" cy="'+y(v)+'" r="4" fill="'+color+'"/><g fill="#455f71" font-size="13"><text x="12" y="16">'+fmt(high)+'</text><text x="12" y="174">'+fmt(low)+'</text><text x="12" y="191">'+tick(pts[0][0])+'</text><text text-anchor="end" x="438" y="191">'+tick(date)+'</text></g></svg>'+
 '<small>前收 '+fmt(prev)+'　'+(daily?'最近 '+pts.length+' 筆日線':nq.interval+' 分鐘取樣 · '+pts.length+' 筆')+'</small></section>';
 };
 return chart('NQ','CME_MINI:NQ1!','小那 NQ')+chart(nq.target,nq.target==='0050'?'TWSE:0050':'TWSE:IX0001',nq.target==='0050'?'元大台灣50':'台股加權指數')+
 '<small style="grid-column:1/-1">'+(nq.interval==='D'?'日線依原市場交易日排列。':(intraday.failed?'本次連線失敗，保留已取得資料。':'')+(intraday.time?'最近查詢 '+intraday.time:'正在查詢…')+' · 報價時間見各圖，兩地交易時段不同。')+'</small>';
}
function nqPage(){
 queueMicrotask(refreshTicks);
 if(S.status==='idle')load();
 return '<div class="tr-root"><div class="head"><div><div class="eyebrow">NASDAQ 100 ／ TAIWAN</div><h1>小那與台股即時動態</h1></div><button class="btn" data-nq-refresh>重新查詢</button></div>'+
 '<div class="tr-controls"><label>台灣標的<select class="field" data-nq="target">'+opts([['TAIEX','加權指數'],['0050','0050 元大台灣50']],nq.target)+'</select></label><label>圖表週期<select class="field" data-nq="interval">'+opts([['5','5 分'],['15','15 分'],['60','1 小時'],['D','日線']],nq.interval)+'</select></label><a href="#nq-test">查看歷史驗證 ↓</a></div>'+
 '<p class="tr-note">Yahoo Finance 延遲行情，交易時段約每 10 分鐘排程擷取，頁面每 2 分鐘檢查。來源、排程及快取可能延遲，休市保留最後一筆。點各圖右上角可另查 TradingView。</p>'+
 '<div class="nq-charts">'+nqCharts()+'</div><section class="tr-panel" id="nq-test">'+(S.status==='error'?'歷史資料讀取失敗，請重新查詢。':nqReport())+'</section></div>';
}
document.addEventListener('change',e=>{
 const key=e.target.dataset?.nq;
 if(!['interval','target','span','end'].includes(key))return;
 nq[key]=key==='span'?Number(e.target.value):e.target.value;
 if(key==='target')document.querySelectorAll('[data-nq="target"]').forEach(el=>el.value=nq.target);
 const root=document.getElementById('nq-test'),charts=document.querySelector('.nq-charts');
 if(root&&key!=='interval')root.innerHTML=nqReport();
 if(charts&&['target','interval'].includes(key))charts.innerHTML=nqCharts();
});
document.addEventListener('click',e=>{
 if(e.target.closest('[data-nq-refresh]')&&S.status!=='loading'){refreshTicks();load();redraw()}
});
window.TradeCompassNQ={html:nqPage};
function signals(code,i){return rules.map(([,n,t])=>flag(delta(code,i,n),t))}

// V1.1 observation panel. No dependency from the original trend rule or backtest.
function watch(i){
 const F=S.watch?.series;
 if(!F)return '<section class="tr-panel" id="risk-daily"><h2>V1.1 籌碼與風險觀察</h2><p>觀察檔尚未取得，原有回測仍可使用。</p></section>';
 const d=S.end,cal=S.calendar,prior=cal[i-1],at=(k,n=0)=>F[k]?.[cal[i-n]],diff=(a,b)=>ok(a)&&ok(b)?a-b:null;
 const val=(v,u='')=>ok(v)?fmt(v)+u:'—',int=v=>ok(v)?v.toLocaleString('zh-TW'):'—',pct=(a,b)=>ok(a)&&b>0?val(100*a/b,'%'):'—';
 const signedInt=v=>ok(v)?(v>0?'+':'')+int(v):'—';
 const flow=j=>S.flow[cal[i-j]]?.foreign?.net;
 const cash=n=>at('cash',n)?.[4],money=n=>ok(n)?sign(n/1e8,' 億'):'—';
 const pos=(n=0,key='TX',who='foreign')=>at('positions',n)?.[key]?.[who]||[];
 const net=n=>diff(...pos(n)),netMove=diff(net(0),net(1)),fm=flow(0),lev=diff(cash(0),cash(1));
 const streak=fn=>{const x=fn(0);if(!ok(x))return '—';let n=0;while(n<=i&&ok(fn(n))&&Math.sign(fn(n))===Math.sign(x))n++;return n+(n<=i&&!ok(fn(n))?'+':'')+' 日'};
 const sumN=(n,fn)=>{const a=Array.from({length:n},(_,j)=>fn(j));return a.every(ok)?a.reduce((x,y)=>x+y,0):null};
 const box=(title,value,detail)=>`<section><b>${title}</b><strong>${value}</strong><small>${detail}</small></section>`;
 const table=(titles,rows)=>`<div class="tr-scroll"><table><thead><tr>${titles.map(x=>'<th>'+x+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`;
 const section=(title,body,open=false)=>`<details class="w11" ${open?'open':''}><summary>${title}</summary>${body}</details>`;
 const note=t=>'<p class="tr-note">'+t+'</p>';
 const rate=F.cbc||{},fx=n=>rate[cal[i-n]],fxRet=n=>change(fx(0),fx(n));
 const labelFX=x=>!ok(x)?'缺資料':x>0?'升值':x<0?'貶值':'持平';
 const quote=n=>ok(n)?n.toFixed(3):'—';
 const pair=(a,b)=>!ok(a)||!ok(b)?'現貨或期貨缺值，暫不判讀':!a||!b?'現貨相抵或淨部位持平':a>0?(b>0?'買超、期貨淨部位上升':'買超、期貨淨部位下降，留意避險'):(b<0?'賣超、期貨淨部位下降':'賣超、期貨淨部位上升，請分別檢視多空單');
 const r=delta('TAIEX',i,1);
 let out=`<section class="tr-panel" id="risk-daily"><div class="tr-row"><h2>V1.1　籌碼與風險觀察</h2><b>${d}</b></div>
 ${note('沿用上方查詢日，前期為 '+prior+'。下列觀察不改變第一版燈號、門檻或回測。— 代表缺值，連續天數後的 + 表示至少。')}
 <div class="tr-cards">
 ${box('新台幣兌美元',labelFX(fxRet(1))+' '+sign(fxRet(1)),quote(fx(0))+' 元／美元，前收 '+quote(fx(1)))}
 ${box('外資現貨',money(fm),(fm>0?'連買 ':fm<0?'連賣 ':'持平 ')+streak(flow))}
 ${box('外資台指期淨部位',int(net(0))+' 口','日增減 '+signedInt(netMove)+' 口'+' · 多減空')}
 ${box('上市融資',ok(cash(0))?val(cash(0)/1e5,' 億'):'—','日增減 '+sign(ok(lev)?lev/1e5:null,' 億'))}
 ${box('融資維持率估計',val(at('maint')?.[0],'%'),'六成情境 · 涵蓋 '+int(at('maint')?.[1])+' 檔')}
 ${box('台灣 VIX',val(at('vix')),'選擇權未平倉 P/C '+val(at('pc')?.[1],'%'))}
 </div><p><b>現貨 × 期貨</b>　${pair(fm,netMove)}。淨部位增加可能來自多單增加或空單減少，期貨亦可能用於避險。</p>
 <p><b>指數 × 融資</b>　${!ok(r)||!ok(lev)?'缺少同日資料':!r||!lev?'指數或融資持平':r<0?(lev>0?'下跌、融資逆勢增加，留意槓桿壓力':'下跌、融資減少，出現去槓桿跡象'):(lev>0?'上漲伴隨融資增加':'上漲但融資減少，留意其他買盤')}。</p>`;
 const history=Object.keys(rate).filter(x=>x<=d&&x>String(+d.slice(0,4)-1)+d.slice(4)).sort();
 const year=history.map(x=>rate[x]);
 const chartDays=cal.slice(i-59,i+1).filter(x=>rate[x]&&S.index[x]);
 function chart(){
 if(chartDays.length<2)return note('共同交易日期不足，暫不繪圖。');
 const lines=[chartDays.map(x=>change(rate[x],rate[chartDays[0]])),chartDays.map(x=>change(S.index[chartDays[0]],S.index[x]))];
 const max=Math.max(...lines.flat(),0.1),min=Math.min(...lines.flat(),-0.1),Y=v=>15+125*(max-v)/(max-min);
 return `<div class="w11-chart"><b style="color:#00796d">台幣 ${sign(lines[0].at(-1))}</b>　<b style="color:#3656c5">加權指數 ${sign(lines[1].at(-1))}</b>
 <svg viewBox="0 0 620 168" role="img" aria-label="台幣與加權指數累積變化，起點為零"><path stroke="#9caec1" stroke-dasharray="4 4" d="M64 ${Y(0)} H610"/><g font-size="12" fill="#53677d"><text x="0" y="15">${sign(max)}</text><text x="0" y="143">${sign(min)}</text><text x="64" y="163">${chartDays[0]}</text><text x="610" y="163" text-anchor="end">${chartDays.at(-1)}</text></g>
 ${lines.map((line,l)=>`<polyline fill="none" stroke="${l?'#3656c5':'#00796d'}" stroke-width="2.5" points="${line.map((v,j)=>[64+j*546/(line.length-1),Y(v)].join(',')).join(' ')}"/>`).join('')}</svg></div>`;
 }
 const peer=['fxKRW','fxJPY','fxCNY'].map(k=>change(at(k),at(k,1)));
 const currencyNote=peer.every(ok)&&ok(fxRet(1))?(peer.every(x=>x<0)&&fxRet(1)<0?'台幣、韓元、日圓、人民幣同步貶值。':peer.every(x=>x>=0)&&fxRet(1)<0?'台幣單獨貶值，其他三種貨幣持平或升值。':fxRet(1)>0&&at('fxDXY')>at('fxDXY',1)?'美元指數走強，台幣仍升值。':'亞洲貨幣相對強弱可由下表比較。'):'部分匯率缺值，暫不做跨市場判讀。';
 const currencies=[['cbc','台幣'],['fxKRW','韓元'],['fxJPY','日圓'],['fxCNY','人民幣'],['fxDXY','美元指數']];
 out+=section('匯率與資金方向',`<p>台幣 ${labelFX(fxRet(1))} ${ok(fxRet(1))?fmt(Math.abs(fx(1)-fx(0))*100)+' 分':''} · 連續 ${streak(j=>diff(fx(j+1),fx(j)))}。近一年美元兌台幣高／低 ${year.length?quote(Math.max(...year))+'／'+quote(Math.min(...year)):'—'}（${year.length} 筆）。${currencyNote}</p>`+
 table(['幣別','報價','當日','5 日','10 日','20 日','60 日'],currencies.map(([k,name])=>[name,quote(at(k)),...[1,5,10,20,60].map(n=>sign(k==='fxDXY'?change(at(k,n),at(k)):change(at(k),at(k,n))))]))+
 note('以台股交易日對齊。每美元可換的當地幣減少即當地幣升值，升貶幅＝前期報價 ÷ 本期報價 − 1。美元指數採一般漲跌幅。台幣採央行銀行間收盤，其他市場依各地報價日，收盤時間不同。')+chart(),true);
 const titles=['外資','投信','自營商'];
 out+=section('三大法人期貨與現貨',table(['契約／法人','多單','日增減','空單','日增減','淨部位','淨變化'],['TX','MTX'].flatMap(k=>['foreign','trust','dealer'].map((who,j)=>{
 const a=pos(0,k,who),b=pos(1,k,who);
 return [(k==='TX'?'台指':'小台')+' · '+titles[j],int(a[0]),signedInt(diff(a[0],b[0])),int(a[1]),signedInt(diff(a[1],b[1])),int(diff(...a)),signedInt(diff(diff(...a),diff(...b)))];
 })))+note('未平倉口數。大台與小台分開顯示，淨部位為多單減空單。')+
 '<p>外資大台空單連增 '+(pos()[1]>pos(1)[1]?streak(j=>diff(pos(j)[1],pos(j+1)[1])):ok(diff(pos()[1],pos(1)[1]))?'0 日':'—')+'。外資現貨累計 '+[5,20,60].map(n=>n+' 日 '+money(sumN(n,flow))).join(' ／ ')+'</p>'+
 table(['日期','現貨億元','多單','空單','淨部位','淨變化','台幣'],Array.from({length:20},(_,n)=>[cal[i-n],money(flow(n)),int(pos(n)[0]),int(pos(n)[1]),int(net(n)),signedInt(diff(net(n),net(n+1))),quote(fx(n))])));
 const tab=(k,fn)=>[0,1].map(n=>fn(at(k,n),n));
 const rows=(list)=>table(['指標',d,prior],list.map(([k,...r])=>[k,...r]));
 const ratio=(a,b)=>ok(a)&&b>0?a/b:undefined;
 const short=n=>at('units',n)?.[3],long=n=>at('units',n)?.[2];
 const q3=n=>ok(n)?n.toLocaleString('zh-TW',{maximumFractionDigits:3}):'—';
 const mv=at('maint')?.[0],prevMv=at('maint',1)?.[0];
 out+=section('融資融券、借券與避險需求',rows([
 ['融資餘額（億）',...tab('cash',a=>fmt(a?.[4]/1e5))],
 ['融資增減（億）',...tab('cash',a=>sign(diff(a?.[4],a?.[3])===null?null:(a[4]-a[3])/1e5,''))],
 ['融資變化率',...tab('cash',a=>sign(change(a?.[3],a?.[4])))],
 ...['融資買進','融資賣出','融資餘額','融券餘額'].map((k,j)=>[k+'（交易單位）',...tab('units',a=>int(a?.[j]))]),
 ['券資比',...tab('units',a=>pct(a?.[3],a?.[2]))],
 ['維持率估計',...tab('maint',a=>val(a?.[0],'%'))],
 ['借券賣出餘額（股）',...tab('borrow',a=>int(a))],
 ['融資／上市市值',...tab('cap',(a,n)=>pct(cash(n)*1000,a))],
 ['近月台指期日盤收盤',...tab('tx',a=>val(a?.[1]))],
 ['期貨－現貨（點）',...tab('tx',(a,n)=>sign(diff(a?.[1],S.index[cal[i-n]]),''))],
 ['台灣 VIX',...tab('vix',a=>val(a))],
 ['P/C 成交量比',...tab('pc',a=>val(a?.[0],'%'))],
 ['P/C 未平倉比',...tab('pc',a=>val(a?.[1],'%'))]
 ])+note('維持率按上市普通股融資餘額 × 估計成本加權，採六成融資假設，未涵蓋帳戶內其他擔保品。市值分母取證交所週報已收錄日，其他日期不套用。P/C 為賣權除以買權。換月會影響正逆價差。'));
 const ma=(n,j)=>sumN(n,k=>at('totalAmount',j+k))/n;
 const weightDay=Object.keys(F.weight||{}).filter(x=>x<=prior).sort().at(-1);
 const ex=n=>{const wd=Object.keys(F.weight||{}).filter(x=>x<=cal[i-n-1]).sort().at(-1),w=F.weight?.[wd]/100,a=delta('TAIEX',i-n,1),b=delta('2330',i-n,1);return ok(a)&&ok(b)&&w>0&&w<1?sign((a-w*b)/(1-w)):'—'};
 const vol=at('totalAmount'),vPrev=at('totalAmount',1),vr=change(vPrev,vol);
 out+=section('市場廣度與成交金額',rows([
 ...['上漲','下跌','平盤','漲停','跌停'].map((k,j)=>[k+'家數',...tab('counts',a=>int(a?.[j]))]),
 ...[20,60,240].map(n=>['站上 '+({20:'月線',60:'季線',240:'年線'})[n]+'（'+n+' 日）',...tab('breadth',a=>pct(...(a?.[n]||[])))]),
 ['52 週新高／新低',...tab('breadth',a=>a?.extremes?a.extremes.slice(0,2).join(' ／ '):'—')],
 ['扣除台積電估計漲跌幅',ex(0),ex(1)],
 ['櫃買指數',...tab('fxOTC',a=>val(a))],['櫃買日漲跌',...tab('fxOTC',(a,n)=>sign(change(at('fxOTC',n+1),a)))],
 ['上市成交額（億）',...tab('totalAmount',a=>fmt(a/1e8))],
 ...[5,20].map(n=>[n+' 日均額（億）',...tab('totalAmount',(a,j)=>{const v=ma(n,j);return v>0?fmt(v/1e8):'—'})]),
 ...['電子','金融','其他產業'].map((k,j)=>[k+'成交占比',...tab('sectors',a=>a?pct(a[j],a.reduce((x,y)=>x+y,0)):'—')])
 ])+note((ok(vr)&&ok(r)?'加權'+(r>0?'上漲':r<0?'下跌':'持平')+'，成交額'+(vr>0?'放大':vr<0?'縮小':'持平')+' '+sign(vr)+'。':'')+'歷史不足的欄位顯示 —。均線及 252 日高低採有完整原始股價的四碼上市普通股，未還原除權息。成交占比依已分類股票計，其他含傳產。台積電以最近可得月末權重'+(weightDay?'（'+weightDay+'，'+val(F.weight[weightDay],'%')+'）':'')+'近似排除，非官方指數。'));
 const fd=S.funds.find(x=>x<=d),members=Object.entries(S.archive.funds[fd]?.stocks||{});
 const details=members.map(([c,[name,w]])=>{
 const prices=cal.slice(i-19,i+1).map(x=>price(c,x)),p=price(c,d),chg=delta(c,i,1);
 const above=prices.length===20&&prices.every(ok)&&!broken(c,cal[i-19],d)?p>prices.reduce((a,b)=>a+b)/20:null;
 return {c,name,w,above,chg,m:at('stockMargin')?.[c],f:at('stockForeign')?.[c]};
 });
 const good=details.filter(x=>ok(x.chg)),aCount=details.filter(x=>x.above!=null);
 const meta=(k,n)=>Object.keys(F[k]||{}).filter(x=>x<=d).sort().reverse()[n];
 const custom=(k,j,fn)=>[0,1].map(n=>{const x=meta(k,n);return x?fn(F[k][x][j],x)+' · '+x:'—'});
 out+=section('0050 資金、成分股與月線',rows([
 ['受益人次（集保）',...custom('owners',0,int)],
 ['發行單位數',...custom('fund',0,int)],
 ['估計規模（億）',...custom('fund',1,v=>fmt(v/1e8))],
 ['每單位估計淨值',...custom('fund',2,q3)],
 ['折溢價',...custom('fund',2,(v,x)=>sign(change(v,F.fund[x][3])))]
 ]).replace('<th>'+d+'</th><th>'+prior+'</th>','<th>截至查詢日最近一期</th><th>前一期</th>')+
 note('受益人次與發行單位按實際公布頻率比對，規模以流通單位數乘以證交所盤末估計淨值，折溢價亦按同日估計淨值計算。')+
 '<p>上漲 '+pct(good.filter(x=>x.chg>0).length,good.length)+' ／ 下跌 '+pct(good.filter(x=>x.chg<0).length,good.length)+'（'+good.length+' 檔可比）。站上月線 '+pct(aCount.filter(x=>x.above).length,aCount.length)+'（'+aCount.length+' 檔可比）。</p>'+
 table(['個股','漲跌幅','月線','融資增減（交易單位）','外資買賣超（股）'],details.sort((a,b)=>b.w-a.w).map(x=>[esc(x.c+' '+x.name),sign(x.chg),x.above==null?'—':x.above?'上方':'未站上',int(x.m),int(x.f)])));
 const shorts=diff(pos()[1],pos(1)[1]),stress=diff(at('vix'),at('vix',1));
 const checks=[['外資現貨',fm],['台指期淨部位變化',netMove],['新台幣',fxRet(1)],['維持率估計變化',diff(mv,prevMv)],['台灣 VIX（反向）',stress==null?null:-stress],['上漲與下跌家數差',diff(at('counts')?.[0],at('counts')?.[1])]];
 const fives=j=>change(S.index[cal[j-5]],S.index[cal[j]]),draw=j=>change(Math.max(...cal.slice(j-59,j+1).map(x=>S.index[x])),S.index[cal[j]]);
 const historyMatches=[];
 for(let j=60;j<i-60;j++){
 const dd=draw(j);
 if(dd<=-15&&Math.abs(dd-draw(i))<=3&&Math.abs(fives(i)-fives(j))<=2)historyMatches.push(cal[j]);
 }
 const down=checks.filter(x=>x[1]<0),up=checks.filter(x=>x[1]>0);
 function pressure(n){
  const x=[flow(n),diff(net(n),net(n+1)),diff(fx(n+1),fx(n)),diff(at('maint',n)?.[0],at('maint',n+1)?.[0]),diff(at('vix',n+1),at('vix',n)),diff(at('counts',n)?.[0],at('counts',n)?.[1])];
  return x.every(ok)?x.filter(t=>t<0).length:null;
 }
 const previous=pressure(1),pNow=pressure(0);
 const evolution=ok(previous)&&ok(pNow)?'六項壓力訊號由 '+previous+' 項變成 '+pNow+' 項，'+(pNow>previous?'壓力擴大':pNow<previous?'壓力減輕':'數量持平')+'。':'今、前兩日未齊六項，暫不判斷風險擴大或減輕。';
 const block=section('股災觀察 · '+down.length+' 項壓力、'+up.length+' 項改善',
 '<p><b>'+evolution+'</b></p><p>壓力增加　'+(down.map(x=>x[0]).join('、')||'無')+'<br>改善跡象　'+(up.map(x=>x[0]).join('、')||'無')+'<br>缺資料　'+(checks.filter(x=>!ok(x[1])).map(x=>x[0]).join('、')||'無')+'</p>'+
 '<p>台指期外資空單'+(!ok(shorts)?'缺資料':shorts<0?'減少 '+int(-shorts)+' 口，可能回補':shorts>0?'增加 '+int(shorts)+' 口':'持平')+'。'+(!ok(lev)?'融資資料不足':lev<0?'融資餘額下降，留意去槓桿後是否止穩。':'尚未見融資餘額下降。')+'</p>'+
 '<p>距 60 日高點 '+sign(draw(i))+'，近 5 日 '+sign(fives(i))+'。類似重挫日 '+historyMatches.length+' 天'+(historyMatches.length?'，最近為 '+historyMatches.slice(-3).join('、'):'')+'。</p>'+
 note('觀察項目按同日正負方向統計，VIX 反向，持平不計。歷史比對排除最近 60 日，篩選自 60 日高點回落至少 15%、跌幅差在 3 個百分點內且 5 日變動差在 2 個百分點內的日期。同一波修正可重複出現，不能據此判定落底。'),true);
 return out.replace('<details',()=>block+'<details')+note('資料來源 · <a href="https://www.cbc.gov.tw/tw/lp-645-1.html" target="_blank" rel="noopener">央行</a> ／ <a href="https://www.taifex.com.tw/cht/3/futContractsDate" target="_blank" rel="noopener">期交所</a> ／ <a href="https://www.twse.com.tw/zh/trading/margin/mi-margn.html" target="_blank" rel="noopener">證交所</a> ／ 集保結算所 ／ Yahoo Finance。海外資料僅供事後對照。')+'</section>';
}
// V1.2. Use only the portfolio known at the previous close.
function attribution(i){
 const prior=S.calendar[i-1],day=S.calendar[i],stocks=S.archive.funds[prior]?.stocks;
 if(!stocks)return null;
 const rows=Object.entries(stocks).map(([c,[name,w]])=>{
  const ret=delta(c,i,1);
  return {c,name,w,ret,close:price(c,day),group:sector(c),pts:ok(ret)&&ok(w)&&w>=0?w*ret/100:null};
 });
 const valid=rows.filter(x=>ok(x.pts)),sum=key=>valid.reduce((s,x)=>s+x[key],0);
 const groups=new Map();
 for(const x of valid){
  const g=groups.get(x.group)||{name:x.group,w:0,pts:0,count:0};
  g.w+=x.w;g.pts+=x.pts;g.count++;groups.set(x.group,g);
 }
 const sort=(a,b)=>Math.abs(b.pts)-Math.abs(a.pts);
 return {rows:rows.sort(sort),valid:valid.sort(sort),parts:[...groups.values()].sort(sort),total:valid.length?sum('pts'):null,coverage:sum('w')};
}
function explain(i){
 const d=S.calendar[i],p=S.calendar[i-1],f=S.watch?.series||{},at=(key,x=d)=>f[key]?.[x];
 const sub=(a,b)=>ok(a)&&ok(b)?a-b:null;
 const r=delta('TAIEX',i,1),e=delta('0050',i,1);
 const fmtInt=x=>ok(x)?x.toLocaleString('zh-TW'):'—',si=x=>ok(x)?(x>0?'+':'')+fmtInt(x):'—';
 const cash=S.flow[d]?.foreign?.net,fx=change(at('cbc'),at('cbc',p));
 const tx=x=>at('positions',x)?.TX?.foreign||[];
 const l=sub(tx(d)[0],tx(p)[0]),s=sub(tx(d)[1],tx(p)[1]),net=sub(l,s);
 const balance=sub(at('cash')?.[4],at('cash',p)?.[4]);
 const m=x=>at('maint',x)?.[0],dm=sub(m(d),m(p)),dv=sub(at('vix'),at('vix',p));
 const breadth=x=>{const a=at('breadth',x)?.[20];return a?.[1]>0?100*a[0]/a[1]:null};
 const lows=x=>at('breadth',x)?.extremes?.[1];
 const [up,down]=at('counts')||[],spread=sub(up,down),db=sub(breadth(d),breadth(p)),dl=sub(lows(d),lows(p));
 const turn=change(at('totalAmount',p),at('totalAmount'));
 const signed=(x,pos,neg)=>!ok(x)?'缺資料':x>0?pos:x<0?neg:'持平';
 const flowMsg=()=>{
  if(![cash,fx,net].every(ok))return '股匯或期貨資料不足，暫不合併判讀。';
  if(!cash||!fx||!net)return '部分指標持平，三者未形成一致方向。';
  if(cash>0&&fx>0)return net>0?'台幣升值、外資買超，台指期淨部位也上升。':'股匯同步走強，但期貨淨部位下降，可能包含避險。';
  if(cash<0&&fx<0)return net<0?'外資賣超、台幣貶值，台指期淨部位也下降，三項同向承壓。':'現貨賣壓與台幣貶值並存，期貨淨部位回升，尚未同步改善。';
  return (cash>0?'外資買超與台幣貶值並存':'台幣升值，但外資仍賣超')+'，期貨淨部位與'+(cash*net>0?'現貨':'匯率')+'方向一致。';
 };
 const leverage=()=>{
  if(![r,balance,dm].every(ok))return '缺少指數、融資或維持率資料，暫不合併判讀。';
  const action=r<0?(balance>0?'下跌中融資逆勢增加':balance<0?'股價與融資同步下滑':'下跌中融資持平'):r>0?(balance>0?'上漲伴隨融資增加':balance<0?'上漲期間融資減少':'上漲期間融資持平'):'大盤持平，融資'+signed(balance,'增加','減少');
  return action+(dm<0?'，維持率走低，擔保壓力增加。':dm>0?'，維持率回升，擔保壓力有所緩和。':'，維持率持平。')+(r<0&&balance<0?'僅憑餘額無法區分主動減碼與被迫賣出。':'');
 };
 const wide=!ok(spread)||!ok(r)?'缺少指數或漲跌家數。':spread*r<0?'指數與多數漲跌股方向分歧，留意權值股影響。':spread*r>0?(r<0?'指數下跌，跌家數多於漲家數，賣壓涵蓋多數漲跌股。':'指數上漲，漲家數多於跌家數，行情有多數漲跌股參與。'):'指數持平或漲跌家數相同。';
 const card=(title,reason,detail)=>'<div><b>'+title+'</b><p>'+reason+'</p><small>'+detail+'</small></div>';
 const pp=x=>sign(x,' 個百分點');
 const pair=(fn,suffix='')=>[p,d].map(x=>ok(fn(x))?fmt(fn(x))+suffix:'—').join(' → ');
 const a=attribution(i);
 const metric=(label,v)=>'<div><small>'+label+'</small><strong class="'+tone(v)+'">'+sign(v)+'</strong></div>';
 let out=`<section class="tr-panel v12" id="why"><div class="tr-row"><h2>V1.2　今日漲跌解析</h2><b>${p} → ${d}</b></div>
 <div class="v12metrics">${metric('加權指數',r)}${metric('0050 市價',e)}<div><small>0050 與大盤差距</small><strong>${sign(sub(e,r),'')}</strong>百分點</div></div>
 <div class="v12grid">
 ${card('市場廣度與波動',wide,'上漲 '+fmtInt(up)+' 家、下跌 '+fmtInt(down)+' 家，成交額 '+sign(turn)+'。<br>站上月線 '+pair(breadth,'%')+'，52 週新低 '+fmtInt(lows(p))+' → '+fmtInt(lows(d))+' 家。<br>台灣 VIX '+pair(x=>at('vix',x)))}
 ${card('外資現貨、匯率與期貨',flowMsg(),'外資現貨 '+(ok(cash)?sign(cash/1e8,' 億元'):'—')+'，台幣'+signed(fx,'升值','貶值')+' '+sign(fx)+'。<br>台指期多單 '+si(l)+' 口、空單 '+si(s)+' 口，淨變化 '+si(net)+' 口。')}
 ${card('融資與擔保壓力',leverage(),'上市融資 '+(ok(balance)?sign(balance/1e5,' 億元'):'—')+'。<br>維持率估計 '+pair(m,'%')+'（'+pp(dm)+'）。採六成融資假設。')}
 </div>`;
 const signals=[
  [cash,'外資賣超','外資買超','外資能否轉買','外資買盤能否延續'],
  [fx,'台幣貶值','台幣升值','台幣能否止貶','台幣能否續強'],
  [net,'外資淨部位下降','外資淨部位上升','淨部位能否回升','淨部位是否續升'],
  [dm,'維持率下滑','維持率回升','維持率能否回升','維持率是否守穩'],
  [sub(0,dv),'VIX 上升','VIX 下降','VIX 能否回落','VIX 是否再度升高'],
  [db,'月線以上占比下降','月線以上占比上升','站上月線比例能否回升','站上月線比例能否續升'],
  [sub(0,dl),'新低家數增加','新低家數減少','新低家數能否收斂','新低家數能否繼續減少']
 ];
 const neg=signals.filter(x=>x[0]<0),pos=signals.filter(x=>x[0]>0);
 const list=(items,j)=>items.map(x=>x[j]).join('、')||'無';
 out+='<div class="v12read"><b>綜合判讀</b>　'+(neg.length&&pos.length?'壓力與改善訊號並存，尚未形成一致方向。':neg.length?'有走弱跡象，尚未觀察到改善訊號。':pos.length?'可比項目出現改善，仍需觀察延續性。':'目前沒有可辨識的方向變化。')+
 '<br><b>壓力</b>　'+list(neg,1)+'<br><b>改善</b>　'+list(pos,2)+'<br><b>下個交易日追蹤</b>　'+(neg.length?list(neg,3):pos.length?list(pos,4):'確認資料完整性與方向變化')+'。</div>'+
 '<p class="tr-note">依查詢日與前一交易日對照，與下方成分股區間比較分開。七項中有 '+signals.filter(x=>ok(x[0])).length+' 項可比，持平不列，缺值顯示 —。同日變化無法證明因果，未納入燈號與預測。</p>';
 out+='<h3>0050 漲跌貢獻</h3>';
 if(!a||!a.valid.length)return out+'<p>'+(a?'缺少可比的成分股收盤價。':'缺少 '+p+' 的持股權重，暫停拆解。')+'</p></section>';
 const {valid,rows,parts,total,coverage}=a,top=valid[0],residual=sub(e,total);
 const bars=arr=>arr.slice(0,5).map(x=>'<div class="v12bar"><span>'+esc(x.name)+'</span><div><i style="width:'+100*Math.abs(x.pts)/(Math.abs(arr[0].pts)||1)+'%;background:'+(x.pts<0?'#b84249':'#00796d')+'"></i></div><b>'+sign(x.pts,'')+'</b></div>').join('');
 const table=(headers,body)=>'<div class="tr-scroll"><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+body.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 const pc=n=>ok(n)?fmt(n)+'%':'—';
 const detail=(label,body)=>'<details class="w11"><summary>'+label+'</summary>'+body+'</details>';
 out+='<p>可比 '+valid.length+'／'+rows.length+' 檔，'+valid.filter(x=>x.ret>0).length+' 檔上漲、'+valid.filter(x=>x.ret<0).length+' 檔下跌、'+valid.filter(x=>x.ret===0).length+' 檔持平。'+
 (top.pts?'影響最大的是 <b>'+esc(top.name)+'</b>，前日權重 '+pc(top.w)+'，當日漲跌 '+sign(top.ret)+'，貢獻 '+pp(top.pts)+'。':'')+
 (ok(e)&&Math.abs(e)>=0.01&&top.pts*e>0&&Math.abs(top.pts)<=Math.abs(e)?'約占市價'+(e>0?'漲':'跌')+'幅的 '+pc(100*top.pts/e)+'。':'')+'</p>'+
 '<div class="v12grid duo"><div><b>個股影響前五名</b>'+bars(valid)+'</div><div><b>產業影響前五名</b>'+bars(parts)+'</div></div>'+
 '<p>按影響絕對值排序，單位為百分點。涵蓋權重 '+pc(coverage)+'，合計估計 '+pp(total)+'，市價漲跌減估計值為 <b>'+pp(residual)+'</b>。</p>'+
 detail('查看全部個股貢獻（'+rows.length+' 檔）',table(['個股','產業','前日權重','收盤價','日漲跌','貢獻（百分點）'],rows.map(x=>[esc(x.c+' '+x.name),esc(x.group),pc(x.w),fmt(x.close),sign(x.ret),sign(x.pts,'')])))+
 detail('查看各產業合計',table(['主產業','可比檔數','前日權重','貢獻（百分點）'],parts.map(x=>[esc(x.name),x.count,pc(x.w),sign(x.pts,'')])))+
 '<p class="tr-note">以 '+p+' 持股權重乘以各股收盤漲跌幅，未還原配息，未將權重放大至 100%。缺價及已標記異常價差略過。差額可能來自折溢價、現金、除息、未涵蓋持股或權重精度。產業依網站主分類歸戶。</p></section>';
 return out;
}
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
 if(!fund)return '<section class="tr-panel" id="tr-stocks"><h2>0050 產業與成分股</h2><p>查詢日以前無留存持股快照，無法重建產業及個股權重。</p></section>';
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
 const codes=Object.entries(S.archive.funds[S.funds.find(d=>d<=S.end)]?.stocks||{});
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
 ['費城半導體','Y:^SOX'],['小那期貨','Y:NQ=F'],['台積電 ADR','Y:TSM'],['NVIDIA','Y:NVDA'],['那斯達克','Y:^IXIC','NASDAQCOM'],['S&P 500','Y:^GSPC','SP500'],['VIX','Y:^VIX','VIXCLS'],['WTI 原油','Y:CL=F','DCOILWTICO'],['美元兌台幣（海外報價）','Y:TWD=X','DEXTAUS'],['美元指數','Y:DX-Y.NYB'],['長天期美債 ETF','Y:TLT'],
 ['美債 2 年殖利率','DGS2'],['美債 10 年殖利率','DGS10'],['聯邦基金利率','FEDFUNDS'],['美國 CPI','CPIAUCSL'],['核心 CPI','CPILFESL'],['美國 PCE 物價','PCEPI'],['非農就業（千人）','PAYEMS'],['失業率','UNRATE'],['失業人數（千人）','UNEMPLOY'],['初領失業金（人）','ICSA'],['實質 GDP','GDPC1'],['美國 M2','M2SL']
];
function macro(){
 const m=S.archive.macro||{};
 const cpi=S.archive.twCpi||{},month=Object.keys(cpi).sort().at(-1);
 const rows=macroList.map(([name,k,alt])=>{
 const key=[k,alt].filter(x=>m[x]?.length>=2).sort((a,b)=>m[b].at(-1)[0].localeCompare(m[a].at(-1)[0]))[0];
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

/* Historical comparison: independent of the original price signals and backtest. */
function compareDates(i){
 const a=S.base,b=S.end,F=S.watch?.series||{},j=S.calendar.indexOf(a);
 const sub=(x,y)=>ok(x)&&ok(y)?y-x:null;
 const scaled=(x,n)=>ok(x)?x/n:null;
 const pc=x=>ok(x)?fmt(x)+'%':'—';
 const pp=x=>sign(x,' 個百分點');
 const at=(key,d)=>F[key]?.[d];
 const pick=(obj,d)=>Object.keys(obj||{}).filter(x=>x<=d).sort().at(-1);
 const obs=(v,d)=>({v,d});
 const exact=(key,fn=x=>x)=>(d)=>obs(fn(at(key,d)),d);
 const asof=(key,fn=x=>x)=>(d)=>{const k=pick(F[key],d);return obs(k?fn(F[key][k]):null,k)};
 const table=(headers,rows)=>'<div class="tr-scroll"><table><thead><tr>'+headers.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 const cell=(x,d,unit)=>ok(x.v)?fmt(x.v)+unit+(x.d&&x.d!==d?'<small>'+esc(x.d)+'</small>':''):'—';
 const items=[];
 const add=(name,get,unit='',kind='absolute')=>{const x=get(a),y=get(b);const diff=sub(x.v,y.v),relative=change(x.v,y.v);items.push({name,x,y,diff,relative});return [esc(name),cell(x,a,unit),cell(y,b,unit),'<span class="'+tone(diff)+'">'+(kind==='rate'?pp(diff):sign(diff,unit))+'</span>',kind==='rate'?'—':sign(relative)]};
 const priceRow=(c,name,unit)=>add(name,d=>obs(price(c,d),d),unit);
 const main=[priceRow('TAIEX','加權指數',' 點'),priceRow('0050','0050 市價',' 元')];
 const risks=[
 add('新台幣／美元',exact('cbc'),' 元'),
 add('韓元／美元',exact('fxKRW')),add('日圓／美元',exact('fxJPY')),add('人民幣／美元',exact('fxCNY')),add('美元指數（日資料）',exact('fxDXY')),
 add('台灣 VIX',exact('vix')),
 ...['foreign','trust','dealer','total'].map((k,n)=>add(['外資','投信','自營商','三大法人合計'][n]+'現貨買賣超',d=>obs(scaled(S.flow[d]?.[k]?.net,1e8),d),' 億元')),
 ...['TX','MTX'].flatMap(k=>['foreign','trust','dealer'].flatMap((who,n)=>['多單','空單','淨部位'].map((label,z)=>add((k==='TX'?'台指期':'小台期')+' '+['外資','投信','自營商'][n]+' '+label,exact('positions',x=>{let q=x?.[k]?.[who];return z===2?sub(q?.[1],q?.[0]):q?.[z]}),' 口')))),
 add('融資餘額',exact('cash',x=>scaled(x?.[4],1e5)),' 億元'),
 ...['融資買進','融資賣出','融資餘額','融券餘額'].map((name,n)=>add(name,exact('units',x=>x?.[n]),' 單位')),
 add('維持率估計',exact('maint',x=>x?.[0]),'%','rate'),
 add('借券賣出餘額',exact('borrow'),' 股'),
 add('台指期日盤收盤',exact('tx',x=>x?.[1]),' 點'),
 add('選擇權 P/C 成交量比',exact('pc',x=>x?.[0]),'%','rate'),
 add('選擇權 P/C 未平倉比',exact('pc',x=>x?.[1]),'%','rate'),
 add('上市成交額',exact('totalAmount',x=>scaled(x,1e8)),' 億元'),
 add('櫃買指數',exact('fxOTC'),' 點'),
 ...['上漲','下跌','平盤','漲停','跌停'].map((name,n)=>add(name+'家數',exact('counts',x=>x?.[n]),' 家')),
 ...[20,60,240].map(n=>add('站上 '+n+' 日均線占比',exact('breadth',x=>x?.[n]?.[1]>0?100*x[n][0]/x[n][1]:null),'%','rate')),
 ...['新高','新低'].map((name,n)=>add('52 週'+name+'家數',exact('breadth',x=>x?.extremes?.[n]),' 家')),
 add('0050 受益人次',asof('owners',x=>x?.[0]),' 人'),
 add('0050 發行單位數',asof('fund',x=>x?.[0]),' 單位'),
 add('0050 估計規模',asof('fund',x=>scaled(x?.[1],1e8)),' 億元'),
 add('0050 估計淨值',asof('fund',x=>x?.[2]),' 元'),
 add('0050 折溢價',asof('fund',x=>change(x?.[2],x?.[3])),'%','rate')
 ];
 const macros=macroList.map(([name,k,alt])=>{
  const macro=S.archive.macro||{};
  // Overseas close dates precede Taiwan session; monthly/quarterly values
  // are retrospective statistical periods, not point-in-time releases.
  const period=['FEDFUNDS','CPIAUCSL','CPILFESL','PCEPI','PAYEMS','UNRATE','UNEMPLOY','GDPC1','M2SL'].includes(k);
  const cutoff=d=>period?d.slice(0,7)+'-01':d;
  const eligible=(key,d)=> (macro[key]||[]).filter(([date,v])=>day(date)&&ok(v)&&date<cutoff(d)).sort((x,y)=>x[0].localeCompare(y[0])).at(-1);
  // Use a common source for the two dates to avoid splicing incompatible series.
  const key=[k,alt].filter(Boolean).find(key=>eligible(key,a)&&eligible(key,b))||[k,alt].filter(Boolean).find(key=>eligible(key,b))||k;
  const get=d=>{const x=eligible(key,d);return obs(x?.[1],x?.[0])};
  const rate=['DGS2','DGS10','FEDFUNDS','UNRATE'].includes(key);
  return add(name+(period?'（統計期）':''),get,rate?'%':'',rate?'rate':'absolute');
 });
 macros.push(add('台灣 CPI 年增率（統計月）',d=>{const z=Object.keys(S.archive.twCpi||{}).filter(x=>x<d.slice(0,7)).sort().at(-1);return obs(S.archive.twCpi?.[z],z)},'%','rate'));
 const headers=['指標',a+'（比較日）',b+'（查詢日）','數值差（B−A）','相對變化'];
 const fa=pick(S.archive.funds,a),fb=pick(S.archive.funds,b),sa=S.archive.funds[fa]?.stocks,sb=S.archive.funds[fb]?.stocks;
 const holdings=Object.keys({...sa,...sb}).map(c=>{
  const x=sa?.[c],y=sb?.[c],wa=sa?(x?x[1]:0):null,wb=sb?(y?y[1]:0):null;
  const p=price(c,a),q=price(c,b),gap=broken(c,a,b);
  return {c,name:(y||x)?.[0],group:sector(c),wa,wb,diff:sub(wa,wb),p,q,gap,ret:gap?null:change(p,q),status:!sa||!sb?'缺快照':x&&!y?'移出':!x&&y?'新增':'留存'};
 }).sort((x,y)=>(y.wb??y.wa??0)-(x.wb??x.wa??0));
 const gRows=[...new Set(holdings.map(r=>r.group))].map(group=>{
  const rows=holdings.filter(x=>x.group===group),wa=sa&&rows.every(x=>ok(x.wa))?rows.reduce((v,x)=>v+x.wa,0):null,wb=sb&&rows.every(x=>ok(x.wb))?rows.reduce((v,x)=>v+x.wb,0):null;
  const valid=rows.filter(x=>ok(x.ret)&&ok(x.wa)&&x.wa>0),coverage=valid.reduce((v,x)=>v+x.wa,0);
  return {group,wa,wb,diff:sub(wa,wb),coverage,ret:coverage>0&&ok(wa)&&Math.abs(coverage-wa)<1e-8?valid.reduce((v,x)=>v+x.wa*x.ret,0)/coverage:null};
 }).sort((x,y)=>(y.wb??y.wa??0)-(x.wb??x.wa??0));
 const ta=change(price('TAIEX',a),price('TAIEX',b)),et=change(price('0050',a),price('0050',b));
 const rows=rules.map(([title,n])=>{const x=delta('TAIEX',j,n),y=delta('TAIEX',i,n),ex=delta('0050',j,n),ey=delta('0050',i,n);return [title+'（'+n+' 日）',badge(signals('TAIEX',j)[rules.findIndex(r=>r[1]===n)])+' '+sign(x),badge(signals('TAIEX',i)[rules.findIndex(r=>r[1]===n)])+' '+sign(y),pp(sub(x,y)),sign(ex)+' → '+sign(ey)]});
 const trend=(x)=>!ok(x)?'資料不足':x>0?'上漲':x<0?'下跌':'持平';
 const changed=holdings.filter(x=>ok(x.diff)&&Math.abs(x.diff)>1e-8).sort((x,y)=>Math.abs(y.diff)-Math.abs(x.diff));
 const industry=gRows.filter(x=>ok(x.diff)&&Math.abs(x.diff)>1e-8).sort((x,y)=>Math.abs(y.diff)-Math.abs(x.diff));
 const riskNames=['新台幣／美元','台灣 VIX','外資現貨買賣超','台指期 外資 淨部位','融資餘額'];
 const observations=riskNames.map(name=>{const x=items.find(t=>t.name===name);return x&&ok(x.diff)?name+' '+(x.diff>0?'增加':x.diff<0?'減少':'持平')+'（'+sign(x.diff,'')+'）':name+' 缺值'}).join('；');
 return '<section class="tr-panel" id="risk"><h2>雙日期比較 · 市場與 0050</h2>'+
 '<div class="tr-controls">'+sel('base','A 比較日',dates(S.priceDays.filter(d=>d<b)),a)+sel('end','B 查詢日',dates(S.ends),b)+'<button class="btn" data-tr-latest>最新兩期</button></div>'+
 '<p class="tr-note">所有下列差異均為 B−A。日資料要求當日有值；週期資料顯示截至該日最近已記錄觀測的日期。— 為缺值，不視為零。原有日變動解析、燈號規則與回測不變。</p>'+
 '<div class="tr-cards"><section><b>加權指數區間</b><strong>'+sign(ta)+'</strong></section><section><b>0050 區間</b><strong>'+sign(et)+'</strong></section><section><b>0050 相對大盤</b><strong>'+pp(sub(ta,et))+'</strong></section></div>'+
 table(headers,main)+'<h3>短、中、長期方向變化</h3>'+table(['週期','A 大盤','B 大盤','動能差','0050 動能 A → B'],rows)+
 '<details class="w11" open><summary>籌碼、匯率、融資、期貨與市場廣度</summary>'+table(headers,risks)+'<p class="tr-note">買賣超是各別日期的當日淨額，差值不是區間累計；多空及淨部位為口數。台幣每美元報價下降代表升值。比率差以百分點表示；負值基期不計相對百分比。</p></details>'+
 '<details class="w11" open><summary>國際市場與總經歷史對照</summary>'+table(headers,macros)+'<p class="tr-note">海外日資料只取早於台股日期的最近觀測日，避免當晚收盤混入；月季資料僅按已結束統計期回看，沒有歷史公布日或修訂版本，不能當作當時已知數據或預測因子。</p></details>'+
 '<h3>0050 產業與成分股權重變化</h3><p>持股快照 A：'+(fa||'尚無紀錄')+' ／ B：'+(fb||'尚無紀錄')+'。'+(fa&&fa===fb?'兩日使用同一留存快照，無法判斷期間實際調整。':'')+'</p>'+
 '<p class="tr-note">只比較實際留存的快照；兩期名單完整時，未列入者權重視為 0。單期缺快照不推估。產業區間漲跌使用 A 期權重，不代表基金實際報酬；缺價或異常價差則不計。</p>'+
 (holdings.length?table(['產業','A 權重','B 權重','權重差','A 權重加權區間漲跌'],gRows.map(x=>[esc(x.group),pc(x.wa),pc(x.wb),pp(x.diff),sign(x.ret)]))+
 '<details class="w11" open><summary>個股權重與價格（'+holdings.length+' 檔）</summary>'+table(['個股','產業','A 權重','B 權重','權重差','A 收盤','B 收盤','區間漲跌','名單狀態'],holdings.map(x=>[esc(x.c+' '+x.name),esc(x.group),pc(x.wa),pc(x.wb),pp(x.diff),fmt(x.p),fmt(x.q),x.gap?'跨異常價差':sign(x.ret),x.status]))+'</details>':'<p>兩日皆無持股快照。</p>')+
 '<h3>區間綜合分析</h3><p>加權'+trend(ta)+' '+sign(ta)+'；0050'+trend(et)+' '+sign(et)+'。'+(ok(ta)&&ok(et)?'0050 '+(et>ta?'優於':et<ta?'落後':'持平於')+'大盤。':'')+'</p><p>'+observations+'。</p>'+
 '<p>'+(!sa||!sb?'持股快照不足，不判讀權重變化。':fa===fb?'快照相同，不推論實際調整。':('權重變動最大產業：'+(industry.length?esc(industry[0].group)+' '+pp(industry[0].diff):'無')+'；個股：'+(changed.length?esc(changed[0].name)+' '+pp(changed[0].diff):'無')+'。新增 '+holdings.filter(x=>x.status==='新增').length+' 檔、移出 '+holdings.filter(x=>x.status==='移出').length+' 檔。'))+'</p>'+
 '<p><b>觀察方針：</b>核對大盤與 0050 相對變化、外資現貨與期貨是否同向，並留意權重集中與波動。權重變化亦可能來自股價變動，不能直接視為基金買賣。以上為歷史觀察，非漲跌預測。</p></section>';
}

function html(){
 const heading='<div class="head"><div><div class="eyebrow">MARKET OUTLOOK ／ 0050 · V1.3</div><h1>市場趨勢與 0050 產業分析</h1></div><button class="btn" data-tr-reload>重新讀取</button></div>';
 if(S.status==='idle')load();
 if(S.status!=='ready')return heading+'<section class="panel tc-pad">'+(S.status==='error'?'無法載入分析資料 · '+esc(S.error):'正在核對交易日與持股…')+'</section>';
 const i=S.calendar.indexOf(S.end);
 return heading+`<div class="tr-root"><div class="tr-controls">${sel('end','查詢日',dates(S.ends),S.end)}${sel('base','比較日',dates(S.priceDays.filter(d=>d<S.end)),S.base)}
 <button class="btn" data-tr-latest>最新兩期</button><a href="#why">V1.2 漲跌解析</a><a href="#risk">V1.1 籌碼與風險</a><a href="#tr-stocks">成分股</a><a href="#tr-review">回推驗證</a><a href="#nq-test">小那驗證</a><a href="?page=nqLive">即時動態 ↗</a></div>
 ${overview(i)}${compareDates(i)}${explain(i)}${watch(i)}${composition(i)}${review(i)}<section class="tr-panel" id="nq-test">${nqReport()}</section>${macro()}</div>`;
}
function move(id){document.getElementById(id)?.scrollIntoView({block:'start'})}
document.addEventListener('change',e=>{
 const k=e.target.dataset?.trField;if(!['end','base','filter','order','h','subject','check'].includes(k))return;
 S[k]=k==='h'?Number(e.target.value):e.target.value;
 if(k==='end'){if(!S.priceDays.includes(S.base)||S.base>=S.end)S.base=S.priceDays.find(d=>d<S.end);S.filter='全部'}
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
if(typeof location!=='undefined' && ['trend0050','nqLive'].includes(new URLSearchParams(location.search).get('page'))){
 const open=()=>window.TradeCompassBridge?.navigate(new URLSearchParams(location.search).get('page'));
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',open,{once:true});else open();
}
})();
