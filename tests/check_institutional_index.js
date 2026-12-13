const assert=require('node:assert/strict');
const events={};
global.window=global;global.document={addEventListener:(k,f)=>events[k]=f,querySelector:()=>null};
const file=require('../data/history/taiex.json'),flows=require('../data/institutional/market-flow.json');
let payload=file;
global.fetch=async url=>({ok:true,json:async()=>url.includes('taiex.json')?payload:flows});
require('../institutional.js');
const {loadFlow,state,indexFor,marketFlows}=TradeCompassInstitutional._test;
(async()=>{
await loadFlow();
const rows=[...flows.records].reverse();
assert.equal(state.indexStatus,'ready');
for(let i=0;i<rows.length;i++){
 const q=indexFor(rows,i),pos=file.rows.findIndex(([d])=>d===rows[i].date);
 assert(pos>0);
 const current=file.rows[pos][1],prior=file.rows[pos-1][1];
 assert.equal(q.cents,Math.round(current*100));
 assert.equal(q.delta,Math.round((current-prior)*100)||0);
 assert(Math.abs(q.pct-(current/prior-1)*100)<1e-8);
}
console.log(rows.length,'matching dates');
events.change({target:{id:'instFlowDays',value:'10'}});
const html=marketFlows();assert.equal((html.match(/data-inst-day=/g)||[]).length,Math.min(10,rows.length));
console.log(html.match(/<div class="inst-index">[\s\S]*?<\/small><\/div>/)[0]);
events.change({target:{id:'instFlowDate',value:rows[1].date}});
assert(marketFlows().includes('截至 '+rows[1].date));
payload={...file,rows:file.rows.filter(([d])=>d!==rows[1].date)};
await loadFlow(true);assert(marketFlows().includes('當日指數尚未收錄'));assert.equal(indexFor(rows,0).delta,null);
payload={};await loadFlow(true);assert(marketFlows().includes('指數讀取失敗'));assert(marketFlows().includes('三大法人總計'));
console.log('PASS');
})();