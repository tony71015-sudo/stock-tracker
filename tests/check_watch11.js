// Compare the original output with and without observations and test edge cases.
const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const ctx={window:{},document:{addEventListener(){}},fetch:async path=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.split('?')[0]))})};
vm.runInNewContext(fs.readFileSync('market.js','utf8').replace('window.TradeCompassTrend={html}', 'window.TradeCompassTrend={S,load,watch,review,overview}'),ctx);
(async()=>{
const {S,load,watch,review,overview}=ctx.window.TradeCompassTrend;
await load();assert.equal(S.status,'ready');
const data=S.watch;assert(data.series);
for(const d of S.ends){
 S.end=d;const i=S.calendar.indexOf(d),render=watch(i);
 assert(!/undefined|NaN|Infinity/.test(render));assert(render.includes('V1.1'));
 const before=overview(i)+review(i);
 S.watch=null;assert.equal(overview(i)+review(i),before);
 S.watch=data;
}
S.end=S.ends[0];
const i=S.calendar.indexOf(S.end),p=S.calendar[i-1];
S.watch={series:{cbc:{[p]:33.008,[S.end]:33.096},positions:{[p]:{TX:{foreign:[300,500]}},[S.end]:{TX:{foreign:[400,550]}}}}};
assert(watch(i).includes('貶值 -0.27%'));assert(watch(i).includes('-150 口'));assert(watch(i).includes('+50.00 口'));
delete S.watch.series.cbc[p];assert(watch(i).includes('缺資料'));
console.log('PASS watch, original score invariance and missing-day handling');
})();