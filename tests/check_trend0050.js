const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');

const events={}; const context={window:{},document:{addEventListener:(k,f)=>events[k]=f},fetch:async url=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(url.split('?')[0],'utf8'))})};
vm.runInNewContext(fs.readFileSync('market.js','utf8').replace('window.TradeCompassTrend={html}', 'window.TradeCompassTrend={S,load,html,price,flag,review,composition,sector}'),context);
const api=context.window.TradeCompassTrend;
(async()=>{
await api.load();const s=api.S;
assert.equal(s.status,'ready',s.error);
const change=(k,value)=>events.change({target:{dataset:{trField:k},value}});
for(const d of s.ends){
 change('end',d);
 assert(s.base<d);
 const h=api.html();assert(h.includes('回推驗證'));
 assert(!/NaN|undefined|Infinity/.test(h));
 assert(h.includes(s.funds.find(x=>x<=d)));
}
change('end',s.ends[0]);change('base',s.priceDays.at(-1));
const html=api.html();console.log(s.end,s.base,s.priceDays.length,s.funds.length,html.match(/data-tr-stock=/g).length);
console.log(html.match(/<button data-tr-stock="2330"[\s\S]*?<\/tr>/)?.[0].slice(0,310));
for(const subject of ['TAIEX','0050','2330']){
 change('subject',subject);
 for(const h of ['0','1','2']){
 change('h',h);
 const i=s.calendar.indexOf(s.end);
 const report=api.review(i);
 console.log(subject,h,report.match(/歷史符合率 [^。]+/)?.[0]);
 change('check',s.end);
 assert(api.review(i).includes('待驗證')||api.review(i).includes('不足'));
 }
}
if(s.base<'2026-09-02'&&s.end>='2026-09-02'&&html.includes('data-tr-stock="6669"')) assert(html.includes('跨除權或異常價差'));
assert.equal(api.flag(null,5),null);assert.equal(api.flag(-5,5),0);
console.log('PASS');
})();