const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{randomUUID}=require('node:crypto')
const {DatabaseSync}=require('node:sqlite')
const {Store}=require('../build/desktop/store')
const {ageing}=require('../build/shared/ageing')
const {supplierAccount}=require('../build/shared/payables')
const {report}=require('../build/shared/reports')
const {gstReport}=require('../build/shared/tax')
const {performanceData}=require('../build/shared/performance')
const {stockReview}=require('../build/shared/stockReview')
const {journal}=require('../build/shared/cash')
const {displayBills}=require('../build/shared/billing')
const {changes}=require('../build/shared/yearOpening')
const password='sample-owner-password'
const vault={isEncryptionAvailable:()=>true,encryptString:s=>Buffer.from(s),decryptString:b=>Buffer.from(b).toString()}
const product=(sku,extra={})=>({sku,name:'Item '+sku,category:'Fertilizer',technical:'',manufacturer:'',hsn:'3102',unit:'bag',barcode:'',buy:'100',sell:'120',minimum:'0',extra:{gst:'5.00'},...extra})
const person=(code,kind)=>({code,name:'Party '+code,kind,phone:'',village:'Demo',mandal:'',address:'',gstin:'',credit:'',extra:{}})
const sale=(o={})=>({period:2026,date:'2027-01-10',series:'FR',party:1,tax:'Local',inclusive:true,place:'36 Telangana',round:true,discount:'0',cash:'0',upi:'0',card:'0',request:randomUUID(),lines:[{lot:1,quantity:'10',rate:'120',discount:'0',gst:'5.00'}],...o})
const settle=(invoice,revision,kind,date,o={})=>({invoice,request:randomUUID(),revision,kind,date,note:'Fixture',method:'',amount:'',quantities:[],...o})
const cash=(o={})=>({request:randomUUID(),period:2026,date:'2026-04-01',kind:'Opening',account:'Cash',amount:500000,note:'Opening',payment:null,...o})
const balance=(v,lot)=>v.inventory.moves.filter(m=>m.lot===lot).reduce((n,m)=>n+(m.kind==='Decrease'?-m.quantity:m.quantity),0)/1000
const due=(v,id)=>Number(-supplierAccount(v,id).due)/100

// Products 1 (imported) and 2 (native), a 2025 import, customer 1, supplier 2 and a 2025 customer 3.
function setup(t,options={}){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'shopdesk-year-')),file=path.join(dir,'w.sqlite')
 let db=new Store(file,vault)
 t.after(()=>{try{db.close()}catch{};fs.rmSync(dir,{recursive:true,force:true})})
 const s={dir,file,day:'2027-04-01',
  run:(...a)=>db.dispatch(...a),
  ok:(...a)=>{const r=db.dispatch(...a);assert.equal(r.error,undefined);return r.view},
  no:(cmd,data,text)=>{const r=db.dispatch(cmd,data);assert.match(r.error||'accepted',text);return r.view},
  store:()=>db,
  tag(sql){db.close();const raw=new DatabaseSync(file);raw.exec(sql);raw.close();s.open()},
  open(){db=new Store(file,vault);db.now=()=>new Date(s.day+'T10:00:00');s.ok('login',{name:'owner',password})},
  form:(o={})=>({to:2027,request:randomUUID(),fingerprint:s.ok('status').yearPlan.fingerprint,shortages:false,lots:[],parties:[],accounts:[],counted:{},...o}),
  start:(o={})=>{s.ok('year',{start:2027});return s.ok('openYear',s.form(o))}
 }
 db.now=()=>new Date(s.day+'T10:00:00')
 const {ok}=s
 ok('setup',{name:'owner',password,shop:'Demo Shop'});ok('year',{start:2026})
 ok('business',{address:'1 Test Street',gstin:'36AAPFU0939F1ZV',phone:''})
 for(const sku of ['A','B','OLD'])ok('product',product(sku))
 for(const p of [1,2,3])ok('lot',{product:p,number:'B'+p,made:'',expiry:p===2?'2027-02-01':''})
 for(const p of [1,2])ok('move',{lot:p,period:2026,kind:'Opening',quantity:'100',reason:'Count',request:randomUUID()})
 for(const [c,k] of [['CUST','Customer'],['SUP','Supplier'],['OLDC','Customer']])ok('party',person(c,k))
 ok('cash',cash());ok('cash',cash({account:'Bank',amount:900000}))
 if(!options.empty)ok('sale',sale())
 s.tag(`UPDATE master_details SET snapshot=json_set(snapshot,'$.period',2026) WHERE kind='product' AND id=1 OR kind='party' AND id=1;
  UPDATE master_details SET snapshot=json_set(snapshot,'$.period',2025) WHERE id=3;`)
 return s
}
function restoreMatches(s){
 const {ok}=s,before=ok('status'),file=ok('backup').backups[0]
 ok('check')
 ok('preview',{file,password})
 const after=ok('restore',{confirm:'RESTORE',password})
 for(const key of ['inventory','book','masters','cash','sales','settlements','purchases','late','later','sourceUse','sourceRefs','openingItems','yearPlan'])assert.deepEqual(after[key],before[key],key)
}

test('one confirmation carries masters, stock, dues, cash and bank',t=>{
 const s=setup(t),{ok}=s
 let v=ok('year',{start:2027})
 assert.deepEqual(v.inventory.products.map(p=>p.sku),['B'])
 assert.equal(v.yearPlan.products,1);assert.equal(v.yearPlan.parties,1);assert.equal(v.yearPlan.stock.length,2);assert.equal(v.yearPlan.revision,0)
 const old=ok('year',{start:2026}).inventory
 v=s.start()
 assert.deepEqual(v.inventory.products.map(p=>p.sku),['A','B'])
 assert.ok(!v.book.people.some(p=>p.code==='OLDC'))
 assert.deepEqual([balance(v,1),balance(v,2)],[90,100])
 assert.ok(v.inventory.moves.every(m=>m.kind==='Opening'))
 assert.equal(due(v,1),1200)
 assert.deepEqual(v.cash.map(c=>[c.account,c.amount]),[['Cash',500000],['Bank',900000]])
 assert.equal(changes(v.yearPlan),0)
 assert.match(v.events[0].action,/^Opened FY 2027–28/)
 ok('sale',sale({period:2027,date:'2027-04-01',cash:'1200'}))
 assert.deepEqual(ok('year',{start:2026}).inventory,old)
 assert.deepEqual(ok('year',{start:2025}).inventory.products.map(p=>p.sku),['B','OLD'])
 ok('year',{start:2027});restoreMatches(s)
})

test('repeat, stale, early and failed-backup confirmations never post twice or partly',t=>{
 const s=setup(t),{ok,no}=s
 no('openYear',{to:2027,request:randomUUID(),fingerprint:'0'.repeat(64),shortages:false,lots:[],parties:[],accounts:[],counted:{}},/Select the new financial year/)
 ok('year',{start:2027})
 s.day='2027-03-31';no('openYear',s.form(),/from 1 April 2027/)
 s.day='2027-04-01'
 const stale=s.form()
 ok('year',{start:2026});ok('sale',sale({date:'2027-03-31'}));ok('year',{start:2027})
 no('openYear',stale,/changed after your review/)
 const save=s.store().recovery.save
 s.store().recovery.save=()=>{throw Error('no disk')}
 assert.ok(s.run('openYear',s.form()).error)
 s.store().recovery.save=save
 if(!ok('status').me)ok('login',{name:'owner',password})
 assert.equal(ok('status').inventory.moves.length,0)
 const form=s.form(),files=ok('status').backups.length
 const v=ok('openYear',form)
 assert.equal(v.backups.length,files+1)
 assert.equal(ok('openYear',form).inventory.moves.length,v.inventory.moves.length)
 assert.equal(balance(v,1),80)
})

test('late March entries post only the difference after April activity',t=>{
 const s=setup(t),{ok}=s
 s.start()
 ok('sale',sale({period:2027,date:'2027-04-02',lines:[{lot:1,quantity:'10',rate:'120',discount:'0',gst:'5.00'}]}))
 let v=ok('year',{start:2026})
 assert.equal(v.nextStarted,true)
 ok('sale',sale({date:'2027-03-30',lines:[{lot:1,quantity:'5',rate:'120',discount:'0',gst:'5.00'}]}))
 ok('settle',settle('FR/2026/000001',0,'Collect','2027-03-31',{method:'Cash',amount:'200'}))
 const credit=ok('settle',settle('FR/2026/000001',1,'Return','2027-03-31',{quantities:['1']})).settlements.at(-1).value
 v=ok('year',{start:2027})
 assert.ok(changes(v.yearPlan)>0);assert.equal(balance(v,1),80)
 v=ok('openYear',s.form())
 assert.equal(balance(v,1),76)
 assert.equal(due(v,1),(280000-credit)/100)
 assert.equal(v.cash.filter(c=>c.account==='Cash').at(-1).amount,520000)
 assert.equal(changes(v.yearPlan),0)
 assert.match(v.events[0].action,/^Updated opening of FY 2027–28/)
 restoreMatches(s)
})

test('shortages carry only when confirmed and survive restore',t=>{
 const s=setup(t),{ok,no}=s
 ok('sale',sale({cash:'12000',allowShortage:true,lines:[{lot:1,quantity:'100',rate:'120',discount:'0',gst:'5.00'}]}))
 ok('year',{start:2027})
 no('openYear',s.form(),/below zero/)
 let v=ok('openYear',s.form({shortages:true}))
 assert.equal(balance(v,1),-10);assert.equal(v.yearPlan.totals.shortages,1)
 restoreMatches(s)
 ok('year',{start:2026});no('sale',sale(),/last printed bill numbers/);ok('numbers',{period:2026,last:{}});ok('sale',sale({cash:'600',date:'2027-03-31',allowShortage:true,lines:[{lot:1,quantity:'5',rate:'120',discount:'0',gst:'5.00'}]}))
 ok('year',{start:2027});no('openYear',s.form(),/below zero/)
 v=ok('openYear',s.form({shortages:true}));assert.equal(balance(v,1),-15)
})

test('typed openings are kept unless selected and counted cash stays fixed',t=>{
 const s=setup(t),{ok}=s
 ok('year',{start:2027})
 ok('move',{lot:2,period:2027,kind:'Opening',quantity:'70',reason:'Typed',request:randomUUID()})
 s.tag("UPDATE master_details SET snapshot=json_set(snapshot,'$.through',2027) WHERE kind='party' AND id=1")
 ok('opening',{party:1,period:2027,revision:1,side:'Debit',amount:'50',reason:'Typed'})
 let v=ok('openYear',s.form({counted:{Cash:480000}}))
 assert.equal(balance(v,2),70);assert.equal(due(v,1),50)
 assert.equal(v.cash.find(c=>c.account==='Cash').amount,480000)
 assert.equal(v.yearPlan.stock[0].entered,70000);assert.equal(v.yearPlan.dues[0].entered,true)
 assert.equal(changes(v.yearPlan),0)
 ok('year',{start:2026});ok('cash',cash({kind:'Expense',date:'2027-03-31',amount:10000}));ok('year',{start:2027})
 v=ok('openYear',s.form({lots:[2],parties:[1]}))
 assert.equal(balance(v,2),100);assert.equal(due(v,1),1200)
 assert.equal(v.cash.filter(c=>c.account==='Cash').at(-1).amount,480000)
 ok('opening',{party:1,period:2027,revision:3,side:'Debit',amount:'1100',reason:'Agreed with customer'})
 v=ok('status');assert.equal(v.yearPlan.dues[0].entered,true);assert.equal(changes(v.yearPlan),0)
 restoreMatches(s)
})

test('imported target years, missing years and negative cash are handled',t=>{
 const s=setup(t),{ok,no}=s
 assert.equal(ok('status').yearPlan,undefined)
 ok('year',{start:2030});assert.equal(ok('status').yearPlan,undefined)
 ok('year',{start:2026});ok('cash',cash({kind:'Other payment',date:'2027-03-01',amount:600000}));ok('cash',cash({kind:'Other payment',account:'Bank',date:'2027-03-01',amount:950000}))
 ok('year',{start:2027});no('openYear',s.form(),/Enter the counted cash/)
 const v=ok('openYear',s.form({counted:{Cash:0}}))
 assert.deepEqual(v.cash.map(c=>c.amount),[0,-50000]);restoreMatches(s)
})

test('a second rollover carries records opened in the first',t=>{
 const s=setup(t),{ok}=s
 s.start();ok('sale',sale({period:2027,date:'2027-05-01'}))
 s.day='2028-04-01';ok('year',{start:2028})
 const v=ok('openYear',{...s.form(),to:2028})
 assert.deepEqual(v.inventory.products.map(p=>p.sku),['A','B'])
 assert.equal(balance(v,1),80);assert.equal(due(v,1),2400)
 // The oldest part is still dated January 2027 after two openings.
 assert.deepEqual(v.openingItems[1].items.map(x=>x[0]).sort(),['2027-01-10','2027-05-01'])
 restoreMatches(s)
})

test('dues keep their bill dates for ageing and interest across 31 March',t=>{
 const s=setup(t,{empty:true}),{ok}=s
 ok('sale',sale({date:'2026-12-31'}));ok('sale',sale({date:'2027-03-20'}))
 ok('settle',settle('FR/2026/000001',0,'Collect','2027-02-01',{method:'Cash',amount:'200'}))
 const old=ageing(ok('status'),'2027-03-31',1800)[0]
 let v=s.start(),row=ageing(v,'2027-04-10',1800).find(r=>r.p.id===1)
 assert.deepEqual(row.buckets.map(Number),[120000,0,0,100000])
 assert.ok(row.interest>old.interest);assert.equal(row.net,220000n)
 v=ok('cash',{kind:'Collection',request:randomUUID(),period:2027,customer:1,date:'2027-04-05',method:'Cash',amount:100000,note:'',parts:[{invoice:'',revision:0,value:100000}]})
 row=ageing(v,'2027-04-10').find(r=>r.p.id===1)
 assert.deepEqual(row.buckets.map(Number),[120000,0,0,0])
 v=ok('opening',{party:1,period:2027,revision:2,side:'Debit',amount:'500',reason:'Corrected'})
 assert.equal(v.openingItems[1].revision,1)
 assert.deepEqual(ageing({...v,cash:[]},'2027-04-10').find(r=>r.p.id===1).buckets.map(Number),[50000,0,0,0])
})

const late=(o={})=>settle('FR/2026/000001',0,'Return','2027-04-05',{quantities:['4'],...o})
test('an April return of a March sale belongs to the new year only',t=>{
 const s=setup(t),{ok,no}=s
 ok('settle',settle('FR/2026/000001',0,'Return','2027-02-01',{quantities:['1']}))
 const march=ok('status'),closing=due(march,1)
 ok('year',{start:2027});no('settle',late({revision:1}),/Complete the year opening/)
 s.start()
 no('settle',late({revision:1,quantities:['9.5']}),/exceeds the remaining sale/)
 no('settle',settle('FR/2026/000001',1,'Collect','2027-04-05',{method:'Cash',amount:'10'}),/customer ledger/)
 no('settle',late({revision:1,date:'2028-04-05'}),/Select the invoice year/)
 const input=late({revision:1});ok('settle',input);let v=ok('settle',input)
 assert.equal(v.late.entries.length,1);assert.equal(v.late.entries[0].number,'CN/2027/000001')
 assert.deepEqual(v.late.sales[0].returned,[1000])
 const value=v.late.entries[0].value,open=Math.round(closing*100)-value
 assert.equal(balance(v,1),95);assert.equal(due(v,1),open/100)
 assert.equal(report(v,true).total.credits,BigInt(value));assert.equal(report(v,true).balances.find(b=>b.p.id===1).net,BigInt(open))
 assert.equal(report(v,true).periods[0][0],'2027-04')
 const gst=gstReport(v,'2027-04');assert.equal(gst.sales[0].kind,'Credit note');assert.equal(gst.sales[0].original,'FR/2026/000001');assert.ok(gst.difference.every(x=>x===0n))
 assert.equal(performanceData(v,'2027-04').credits,BigInt(value));assert.doesNotThrow(()=>stockReview(v,'2027-04-10'))
 assert.equal(ageing(v,'2027-04-10')[0].net,BigInt(open))
 no('settle',settle('FR/2026/000001',2,'Refund','2027-04-06',{method:'Cash',amount:'100'}),/reduced the customer/)
 v=ok('sale',sale({period:2027,date:'2027-04-06',cash:'1200'}));displayBills(v)
 assert.equal(v.late.sales[0].sale.number,'FR/1 (FY 2026–27)');assert.equal(v.late.entries[0].input.invoice,'FR/1 (FY 2026–27)');assert.equal(v.sales[0].number,'FR/1')
 v=ok('year',{start:2026})
 assert.equal(due(v,1),closing);assert.equal(v.later.length,1);assert.equal(v.settlements.length,1)
 assert.deepEqual(v.inventory,march.inventory);assert.equal(gstReport(v,'').sales.length,2)
 no('settle',settle('FR/2026/000001',2,'Collect','2027-03-31',{method:'Cash',amount:'10'}),/latest entry/)
 v=ok('year',{start:2027});assert.equal(changes(v.yearPlan),0);restoreMatches(s)
 s.day='2028-04-01';ok('year',{start:2028})
 v=ok('openYear',{...s.form(),to:2028});assert.equal(due(v,1),open/100);assert.equal(balance(v,1),85)
})

test('a walk-in return after March can be refunded up to its own credit',t=>{
 const s=setup(t,{empty:true}),{ok,no}=s
 ok('sale',sale({party:null,cash:'1200'}));s.start()
 no('settle',settle('FR/2026/000001',0,'Refund','2027-04-05',{method:'Cash',amount:'10'}),/exceeds the available/)
 ok('settle',late())
 no('settle',settle('FR/2026/000001',1,'Refund','2027-04-05',{method:'Cash',amount:'480.01'}),/exceeds the available/)
 const v=ok('settle',settle('FR/2026/000001',1,'Refund','2027-04-05',{method:'Cash',amount:'480'}))
 assert.equal(journal(v,'2027-04-05').closing,BigInt(500000+120000-48000));assert.equal(report(v,false).walkIn,0n)
 restoreMatches(s)
})

test('a refund already due on 31 March can be paid in April',t=>{
 const s=setup(t,{empty:true}),{ok,no}=s
 ok('sale',sale({party:null,cash:'1200'}));ok('settle',settle('FR/2026/000001',0,'Cancel','2027-03-31',{quantities:['10']}))
 ok('sale',sale({cash:'1200'}));ok('settle',settle('FR/2026/000002',0,'Cancel','2027-03-31',{quantities:['10']}))
 s.start();assert.equal(due(ok('status'),1),-1200)
 no('settle',settle('FR/2026/000001',1,'Refund','2027-04-02',{method:'Cash',amount:'1200.01'}),/exceeds the available/)
 for(const n of [1,2])ok('settle',settle('FR/2026/00000'+n,1,'Refund','2027-04-02',{method:'Cash',amount:'1200'}))
 const v=ok('status');assert.equal(due(v,1),0);assert.equal(journal(v,'2027-04-02').closing,500000n)
 restoreMatches(s)
})

test('a customer who settled in April can be refunded for a March return',t=>{
 const s=setup(t),{ok}=s
 s.start();ok('cash',{kind:'Collection',request:randomUUID(),period:2027,customer:1,date:'2027-04-02',method:'Cash',amount:120000,note:'',parts:[{invoice:'',revision:0,value:120000}]})
 ok('settle',late());const v=ok('settle',settle('FR/2026/000001',1,'Refund','2027-04-06',{method:'UPI',amount:'480'}))
 assert.equal(due(v,1),0)
})

const buy=(kind,ref,date,lines,o={})=>({kind,party:2,period:Number(date.slice(0,4))-(date.slice(5)<'04'?1:0),date,ref,note:'Fixture',request:randomUUID(),lines,...o})
test('April bills and returns can use March receipts and bills',t=>{
 const s=setup(t),{ok,no}=s
 ok('purchase',buy('Receipt','DC1','2027-03-20',[{lot:2,source:null,quantity:'50',amount:'0'}]))
 ok('purchase',buy('Bill','INV0','2027-03-21',[{lot:2,source:1,quantity:'10',amount:'1000'}]))
 const april=buy('Bill','INV1','2027-04-05',[{lot:2,source:1,quantity:'40',amount:'4000'}])
 ok('year',{start:2027});no('purchase',april,/Complete the year opening/)
 s.start()
 const sources=s.store().priorEntries().sources
 assert.deepEqual(sources.map(x=>[x.kind,x.ref,x.left]),[['Receipt','DC1',40000],['Bill','INV0',10000]])
 no('purchase',{...april,lines:[{lot:2,source:1,quantity:'41',amount:'4000'}]},/exceeds the remaining/)
 let v=ok('purchase',april)
 assert.equal(balance(v,2),150);assert.equal(due(v,2),-5000);assert.match(v.sourceRefs[1],/Receipt DC1 \(FY 2026–27\)/)
 v=ok('purchase',buy('Return','RET1','2027-04-06',[{lot:2,source:2,quantity:'10',amount:'1000'}]))
 assert.equal(balance(v,2),140);assert.equal(due(v,2),-4000)
 assert.equal(changes(v.yearPlan),0)
 v=ok('year',{start:2026});assert.equal(due(v,2),-1000);assert.deepEqual(v.sourceUse,{1:40000,2:10000})
 no('purchase',buy('Bill','INV2','2027-03-31',[{lot:2,source:1,quantity:'1',amount:'100'}]),/exceeds the remaining/)
 ok('year',{start:2027});restoreMatches(s)
})

test('previous-year documents are only released to a signed-in owner after opening',t=>{
 const s=setup(t),{ok}=s
 ok('year',{start:2027});assert.equal(s.store().priorEntries(),null)
 s.start();assert.equal(s.store().priorEntries().sales.length,1)
 ok('logout');assert.equal(s.store().priorEntries(),null)
})
