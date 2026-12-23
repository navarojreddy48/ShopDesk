const test=require('node:test'),assert=require('node:assert/strict')
const {report,estimate}=require('../build/shared/reports')
function sample(){
 return {inventory:{products:[{id:1,buy:70000}],lots:[{id:1,product:1}]},
 book:{people:[{id:1,kind:'Both'}],entries:[{party:1,amount:200,side:'Credit'},{party:1,amount:500,side:'Debit'}]},
 sales:[{number:'A',details:[{costRate:'70'}],draft:{party:1,date:'2025-04-30',lines:[{quantity:'2',lot:1,gst:'0'}]},result:{total:23600,base:20000,due:13600}}],
 settlements:[{input:{invoice:'A',date:'2025-05-01',kind:'Return'},value:11800,parts:[{index:0,units:1000,base:10000}]},
 {input:{invoice:'A',date:'2025-05-02',kind:'Collect'},value:1800}],
 purchases:{docs:['Receipt','Bill','Return','Payment'].map((kind,id)=>({id,kind,party:1,date:'2025-04-14'})),lines:[0,8000,1000,5000].map((amount,document)=>({document,amount}))}}
}
test('credit follows return date, profit excludes tax and restored stock',()=>{
 const v=sample(),r=report(v,true)
 assert.deepEqual(r.periods.map(([k,x])=>[k,estimate(x)]),[['2025-04',6000n],['2025-05',-3000n]])
 assert.equal(estimate(r.total),3000n)
 assert.equal(r.total.received,11800n)
 assert.equal(report(v,false).periods.length,4)
})
test('combined opening counted once and purchase payments separated',()=>{
 const r=report(sample(),true)
 assert.equal(r.total.bills-r.total.returns,7000n)
 assert.equal(r.balances[0].sales,0n)
 assert.equal(r.balances[0].net,-1500n)
})
test('missing cost suppresses estimates',()=>{
 const v=sample();delete v.sales[0].details[0].costRate
 assert.equal(estimate(report(v,true).total),null)
})
test('walk-in cancellation and partial refund are separate from sales',()=>{
 const v=sample();v.sales[0].draft.party=null;v.sales[0].result.due=0
 const [a,b]=v.settlements;a.input.kind='Cancel';a.parts[0].units=2000;a.parts[0].base=20000;a.value=23600;b.input.kind='Refund'
 const r=report(v,true)
 assert.equal(r.walkIn,-21800n);assert.equal(r.total.refund,1800n);assert.equal(estimate(r.total),0n)
})

test('historical margin ignores repricing, removes GST and unwinds fractional costs exactly',()=>{
 const v=sample()
 v.inventory.products[0].buy=999000
 v.sales[0].details[0].costRate='82.60'
 v.sales[0].draft.lines[0].gst='18'
 assert.equal(estimate(report(v,true).total),3000n)
 v.sales[0].details[0].costRate='0.0059'
 const first=v.settlements[0]
 v.settlements=[first,{...first,input:{...first.input,date:'2025-06-01'}}]
 assert.equal(report(v,true).total.cost,0n)
})

const {performanceData,percent}=require('../build/shared/performance')
function business(){
 const v=sample()
 v.profile={active:2025}
 Object.assign(v.book.people[0],{code:'P1',village:'  West  farm '})
 Object.assign(v.inventory.products[0],{sku:'AG',name:'Grain',category:'Seed',unit:'kg'})
 v.masters={details:[{kind:'party',id:1,period:2025}]}
 Object.assign(v.sales[0].details[0],{sku:'AG',name:'Grain',unit:'kg'})
 v.sales[0].result.lines=[{base:20000}]
 v.cash=[{date:'2025-05-01',period:2025,kind:'Expense',amount:1250}]
 return v
}
test('product, village and performance results reconcile across months and return dates',()=>{
 const v=business(),a=performanceData(v),p=a.products[0]
 assert.equal(a.months.length,12)
 assert.equal(a.months[11].ym,'2026-03')
 assert.equal(p.quantity,1000n)
 assert.equal(p.base-p.cost,a.profit)
 assert.equal(a.profit,3000n)
 assert.equal(a.result,1750n)
 assert.equal(a.villages[0].name,'WEST FARM')
 assert.equal(a.villages[0].net,a.sales)
 const m=performanceData(v,'2025-05')
 assert.equal(m.products[0].quantity,-1000n)
 assert.equal(m.result,-4250n)
 assert.equal(m.collected,1800n)
 assert.equal(percent(1n,3n),'33.33%')
 assert.equal(percent(-1n,0n),'—')
})
test('archive amounts contribute to village sales without fabricating margin or a village',()=>{
 const v=business()
 v.originals=[{date:'2025-04-30',type:'SV',amount:5000n,accountCode:'P1',details:[{sku:'AG',amount:5000n,qty:'1'}]},
  {date:'2025-05-01',type:'SR',amount:100n,details:[]}]
 const a=performanceData(v)
 assert.equal(a.sales,16700n)
 assert.equal(a.products[0].archive,5000n)
 assert.equal(a.profit,3000n)
 assert.equal(a.villages.find(x=>x.name==='Unassigned').net,-100n)
 assert.equal(a.villages.reduce((n,x)=>n+x.net,0n),a.sales)
 delete v.sales[0].details[0].costRate
 assert.equal(performanceData(v).result,null)
})
