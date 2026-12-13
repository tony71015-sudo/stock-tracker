// Compare the original output with and without observations and test edge cases.
const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const ctx={window:{},document:{addEventListener(){}},fetch:async path=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.split('?')[0]))})};
vm.runInNewContext(fs.readFileSync('market.js','utf8').replace('window.TradeCompassTrend={html}', 'window.TradeCompassTrend={S,load,explain,attribution,review,overview}'),ctx);
(async()=>{
const {S,load,explain,attribution,review,overview}=ctx.window.TradeCompassTrend;
await load();assert.equal(S.status,'ready');
const data=S.watch;
for(const d of S.ends){
 S.end=d;const i=S.calendar.indexOf(d),html=explain(i);
 assert(!/undefined|NaN|Infinity/.test(html));assert(html.includes("V1.2"));
 const a=attribution(i);
 if(a&&a.valid.length)assert(Math.abs(a.parts.reduce((n,x)=>n+x.pts,0)-a.total)<1e-8);
 const before=overview(i)+review(i);
 S.watch=null;assert(!/undefined|NaN|Infinity/.test(explain(i)));assert.equal(before,overview(i)+review(i));S.watch=data;
}
const i=S.calendar.indexOf('2026-12-11');
if(S.archive.funds['2026-12-10']&&S.archive.closes['2026-12-11']){
 const a=attribution(i);assert.equal(a.valid.length,50);assert.equal(a.valid[0].w,59);assert.equal(a.total.toFixed(2),'-5.32');
 assert(explain(i).includes('47 檔下跌'));assert(explain(i).includes('-0.11 個百分點'));
 delete S.archive.closes['2026-12-11']['2330'];assert.equal(attribution(i).valid.length,49);
 delete S.archive.funds['2026-12-10'];assert.equal(attribution(i),null);
}
console.log('PASS V1.2',S.ends.length);
})();