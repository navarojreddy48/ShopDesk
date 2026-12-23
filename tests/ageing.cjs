const test=require('node:test'),assert=require('node:assert/strict')
const {ageing}=require('../build/shared/ageing')
const {journal,ledger}=require('../build/shared/cash')
const view=()=>({
 profile:{active:2025},book:{people:[{id:1},{id:2}],entries:[{party:1,side:'Debit',amount:10000}]},
 cash:[],settlements:[],sales:[],purchases:{docs:[],lines:[]}
})
test('opening, linked receipts, date cutoff and simple interest after grace',()=>{
 const v=view()
 v.sales.push({number:'FR/1',draft:{party:1,date:'2025-06-01'},result:{total:8000,due:6000,cash:2000,card:0,upi:0}})
 v.settlements.push({number:'RC/1',input:{invoice:'FR/1',date:'2025-06-10',kind:'Collect',method:'UPI'},value:3000})
 assert.equal(ageing(v,'2025-06-09')[0].net,16000n)
 const a=ageing(v,'2025-06-30',3650,30)[0]
 assert.deepEqual(a.buckets,[3000n,0n,10000n,0n])
 assert.equal(a.interest,600n)
 assert.equal(a.net,ledger(v,journal(v,'2025-06-30').lines,1).net)
})
test('supplier checkout applies to its bill and unassigned payments settle oldest first',()=>{
 const v=view()
 v.purchases.docs=[{id:1,party:2,date:'2025-04-01',kind:'Bill',ref:'A'},
  {id:2,party:2,date:'2025-07-01',kind:'Bill',ref:'B',adjustments:{payment:{cash:2000,upi:0,card:0}}},
  {id:3,party:2,date:'2025-07-02',kind:'Payment',ref:'P'}]
 v.purchases.lines=[{document:1,amount:5000},{document:2,amount:7000},{document:3,amount:3000}]
 const a=ageing(v,'2025-07-10',1200)[1]
 assert.deepEqual(a.buckets,[5000n,0n,0n,2000n])
 assert.equal(a.net,-7000n)
 assert.equal(a.interest,0n)
})
