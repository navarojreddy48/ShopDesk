const test=require('node:test'),assert=require('node:assert/strict')
const {previousRates}=require('../build/src/previousRates')
const {belowCost,suggestRate,repeatSale,purchaseMatch}=require('../build/shared/entryChecks')
const {priceBill,emptyCharges}=require('../build/shared/billCharges')
const {calculate}=require('../build/shared/sales')
const date='2026-07-12',period=2026
const draft={period,date,party:1,request:'new',lines:[{quantity:'2',lot:1,rate:'105',discount:'0',gst:'5'}],inclusive:true,tax:'Local',series:'FR',round:false,discount:'0',cash:'0',upi:'0',card:'0'}
const fixture=()=>({inventory:{lots:[{id:1,product:7},{id:2,product:7}]},book:{people:[{id:1}]},profile:{active:period},settlements:[],sales:[{draft:{...draft,request:'old'},number:'FR/9',result:{total:21000}}],purchases:{docs:[{kind:'Bill',ref:'INV-45',party:1,period,date,request:'old',id:9}],lines:[{document:9,lot:2,quantity:2000,amount:21000}]}})
test('target margin uses adjusted cost and rounds up, invalid inputs give no suggestion',()=>{
 const p=priceBill({...emptyCharges(),amounts:['200'],discounts:['10'],discount:'15',freight:'5'})
 assert.equal(suggestRate(p.lines[0],'2','10'),'100.00')
 assert.equal(suggestRate(10000n,'1','10'),'111.12')
 assert.equal(suggestRate(10000n,'2.5','20'),'50.00')
 for(const m of ['100','','-1','NaN'])assert.equal(suggestRate(100n,'1',m),'')
 assert.equal(suggestRate(100n,'0','10'),'')
})
test('tax-exclusive comparison detects discount below cost, no false warning for missing cost',()=>{
 const check=d=>belowCost('105','2','5',calculate(d).lines[0].base)
 assert.equal(check(draft),false)
 assert.equal(check({...draft,discount:'1'}),true)
 assert.equal(check({...draft,discount:'1',freight:'1'}),false)
 assert.equal(belowCost('','1','5',100),false)
})
test('five latest rates keep ties in posting order and exclude edited, cancelled and future entries',()=>{
 const v=fixture()
 v.sales=Array.from({length:9},(_,i)=>({number:'FR/'+i,draft:{...draft,request:String(i),date:i===8?'2026-08-01':date,lines:[{lot:1,rate:String(i+1)}]}})).reverse()
 v.settlements=[{input:{kind:'Cancel',invoice:'FR/7'}}]
 assert.deepEqual(previousRates(v,'sale',1,date,'6').get(7).map(x=>x.rate),[6,5,4,3,2])
 assert.equal(previousRates(v,'purchase',1,date).get(7)[0].rate,105)
 assert.equal(previousRates(v,'purchase',1,date,'old').size,0)
 assert.equal(previousRates(v,'sale',2,date).size,0)
})
test('sales warnings aggregate batches and ignore cancellations, different parties and self edits',()=>{
 const v=fixture()
 assert.equal(repeatSale(v,{...draft,lines:[{lot:1,quantity:'1'},{lot:2,quantity:'1'}]},21000),'FR/9')
 for(const patch of [{party:2},{request:'old'},{date:'2026-06-01'}])assert.equal(repeatSale(v,{...draft,...patch},21000),undefined)
 v.settlements=[{input:{kind:'Cancel',invoice:'FR/9'}}]
 assert.equal(repeatSale(v,draft,21000),undefined)
})
test('supplier duplicate scope and distinction between blocked and possible matches',()=>{
 const match=(ref,party=1,request='new',amount=21000n)=>purchaseMatch(fixture(),party,period,date,ref,request,[{product:7,quantity:'2'}],amount)
 assert.equal(match(' inv-45 ').exact,true)
 assert.equal(match('INV/45',1,'new',99n).exact,false)
 assert.equal(match('other').exact,false)
 assert.equal(match('INV-45',2),undefined)
 assert.equal(match('INV-45',1,'old'),undefined)
 assert.equal(match('other',1,'new',20999n),undefined)
})
