const fs=require('fs'),vm=require('vm'),assert=require('assert').strict;
const ctx={queueMicrotask:()=>{},window:{},document:{addEventListener(){}},fetch:async path=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.split('?')[0]))})};
vm.runInNewContext(fs.readFileSync('market.js','utf8').replace('window.TradeCompassTrend={html}', 'window.TradeCompassTrend={S,load,nqPairs,nqReport,nq,nqPage}'),ctx);
(async()=>{
 const {S,load,nqPairs,nqReport,nq,nqPage}=ctx.window.TradeCompassTrend;
 await load();assert.equal(S.status,'ready');
 for(const c of ['TAIEX','0050']){
 nq.target=c;
 const a=nqPairs(c,S.calendar.at(-1));
 assert(a.length>15);assert(a.every(t=>t.date<t.d));assert.equal(new Set(a.map(t=>t.date)).size,a.length);
 assert(!/undefined|NaN|Infinity/.test(nqPage()));
 console.log(c,a.length,a.at(-1));
 }
 S.calendar=['2026-12-10','2026-12-11','2026-12-14','2026-12-15'];
 S.index=Object.fromEntries(S.calendar.map((d,i)=>[d,100+i]));
 S.archive.macro['Y:NQ=F']=[['2026-12-10',100],['2026-12-11',102],['2026-12-15',95]];
 const rows=nqPairs('TAIEX','2026-12-15');
 assert.equal(rows.length,1);assert(rows[0].same&&rows[0].d==='2026-12-14');
 assert.equal(nqPairs('TAIEX','2026-12-11').length,0);
 console.log('PASS');
})();