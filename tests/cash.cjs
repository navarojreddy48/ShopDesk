const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto')
const {Store}=require('../build/desktop/store')
const {supplierAccount}=require('../build/shared/payables')
const {DatabaseSync}=require('node:sqlite')
const password='testing-password-123'
const supplier={code:'S01',kind:'Supplier',name:'Test supplier',phone:'',address:'',mandal:'',village:'',gstin:'',credit:''}
const line=(source=null,quantity='10',amount='0',lot=1)=>({source,quantity,amount,lot})
function doc(kind,ref,lines=[line()],party=1){return {kind,ref,party,period:2025,date:'2025-09-10',note:'Fixture',request:crypto.randomUUID(),lines}}
function setup(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'desk-buy-')),file=path.join(dir,'db.sqlite'),db=new Store(file)
 t.after(()=>{db.close();fs.rmSync(dir,{recursive:true,force:true})})
 const ok=(...args)=>{const r=db.dispatch(...args);assert.ok(!r.error,r.error);return r.view}
 const buy=d=>ok('purchase',d)
 const reject=d=>assert.ok(db.dispatch('purchase',d).error)
 const state=()=>ok('status')
 const due=()=>supplierAccount(state(),1).due
 const stock=(id=1)=>state().inventory.moves.filter(m=>m.lot===id).reduce((n,m)=>n+(m.kind==='Decrease'?-m.quantity:m.quantity),0)
 ok('setup',{name:'owner',shop:'Demo',password});ok('year',{start:2025})
 ok('party',supplier);ok('party',{...supplier,code:'S02'});ok('party',{...supplier,code:'C01',kind:'Customer'})
 ok('product',{name:'Seed',sku:'A',barcode:'',technical:'',manufacturer:'',hsn:'',unit:'kg',category:'Seed',buy:'10',sell:'15',minimum:'1'})
 for(const number of ['A','B'])ok('lot',{number,product:1,made:'',expiry:''})
 return {ok,buy,reject,state,due,stock,file,db}
}
const {journal,ledger}=require('../build/shared/cash')
const day='2025-09-10'
const voucher=(kind,amount,extra={})=>({kind,amount,period:2025,date:kind==='Opening'?'2025-04-01':day,account:'Cash',note:'test',request:crypto.randomUUID(),payment:null,...extra})
test('openings, transfers, spending, counts and daily carry forward',t=>{
 const {ok,state}=setup(t)
 for(const a of [voucher('Opening',100),voucher('Opening',10000),voucher('Opening',5000,{account:'Bank'}),voucher('Deposit',3500),voucher('Withdrawal',1000),voucher('Expense',300),voucher('Count',7100)])ok('cash',a)
 const j=journal(state(),day)
 assert.equal(j.cash,10000n);assert.equal(j.closing,7200n);assert.equal(j.bankEnd,7500n)
 assert.equal(j.expenses,300n);assert.equal(j.counts[0].amount,7100)
 assert.equal(journal(state(),'2025-09-11').cash,7200n)
})
test('supplier method correction never duplicates a payment',t=>{
 const {ok,buy,state,db}=setup(t)
 buy(doc('Payment','p1',[line(null,'0','150.01',null)]))
 assert.equal(journal(state(),day).pending.length,1)
 ok('cash',voucher('Supplier method',0,{payment:1}))
 assert.equal(journal(state(),day).closing,-15001n)
 ok('cash',voucher('Supplier method',0,{payment:1,account:'Bank'}))
 const j=journal(state(),day)
 assert.equal(j.pending.length,0);assert.equal(j.closing,0n);assert.equal(j.bankEnd,-15001n)
 assert.equal(ledger(state(),j.lines,1).net,15001n)
 assert.ok(db.dispatch('cash',voucher('Supplier method',0,{payment:2})).error)
})
test('cash validation, retries, year isolation, backup restore and authentication',t=>{
 const {ok,state,db}=setup(t),a=voucher('Expense',400)
 ok('cash',a);ok('cash',a);assert.equal(state().cash.length,1)
 for(const bad of [{...a,amount:401},voucher('Expense',0),voucher('Count',-1),voucher('Opening',100,{date:day}),voucher('Deposit',500,{date:'2026-04-01'})])assert.ok(db.dispatch('cash',bad).error)
 const file=ok('backup').backups[0]
 ok('year',{start:2026});assert.equal(state().cash.length,0)
 assert.equal(ok('preview',{file,password}).preview.cash,1)
 assert.equal(ok('restore',{confirm:'RESTORE',password}).cash[0].amount,400)
 ok('logout');assert.ok(db.dispatch('cash',a).error)
})
test('sale split, partial collection, credit and refund reconcile to ledger',()=>{
 const v={cash:[],purchases:{docs:[],lines:[]},book:{entries:[{party:1,amount:200,side:'Debit'}]},
 sales:[{number:'X',draft:{party:1,date:day},result:{total:10000,cash:3000,upi:1000,card:2000,due:4000}}],
 settlements:[['Collect','Cash',2000],['Return','',3000],['Refund','UPI',1000]].map(([kind,method,value])=>({input:{invoice:'X',date:day,kind,method},value}))}
 const j=journal(v,day)
 assert.equal(j.closing,5000n);assert.equal(j.bankEnd,2000n);assert.equal(ledger(v,j.lines,1).net,200n)
})


test('daily count and bank reconciliation persist without posting duplicate transactions',t=>{
 const {ok,db,state}=setup(t)
 const {bankLines,reconciliation}=require('../build/shared/closingReview')
 ok('cash',voucher('Opening',50000))
 ok('cash',voucher('Deposit',10000))
 ok('cash',voucher('Expense',1000,{account:'Bank'}))
 const cash=voucher('Count',40050,{closing:{counts:[0,2,0,0,0,0,0,0,0],loose:50,expected:40000}})
 assert.ok(db.dispatch('cash',{...cash,amount:40000}).error)
 ok('cash',cash)
 const lines=bankLines(state(),day),matched=[lines[0].key]
 assert.equal(reconciliation(lines,new Set(matched),9000n).expected,10000n)
 const review=voucher('Bank review',10000,{account:'Bank',statement:{matched,pending:-1000,expected:9000,lineCount:2}})
 assert.ok(db.dispatch('cash',{...review,statement:{...review.statement,matched:['unknown']}}).error)
 assert.equal(db.dispatch('cash',voucher('Expense',100)).needsReason,day)
 assert.ok(db.dispatch('cash',voucher('Expense',-100,{closedReason:'Late slip'})).error)
 ok('cash',{...review,request:crypto.randomUUID(),amount:-100})
 ok('cash',review)
 assert.equal(journal(state(),day).closing,40000n)
 assert.equal(journal(state(),day).bankEnd,9000n)
 ok('check')
 const file=ok('backup').backups[0]
 ok('preview',{file,password})
 const recovered=ok('restore',{confirm:'RESTORE',password})
 assert.deepEqual(recovered.cash.at(-1).statement,review.statement)
 assert.equal(journal(recovered,day).counts[0].closing.loose,50)
 ok('cash',voucher('Withdrawal',100,{closedReason:'Bank slip found later'}))
 assert.match(db.dispatch('status').view.events[1].action,/closed day 2025-09-10 · Bank slip found later/)
 assert.ok(db.dispatch('cash',{...review,request:crypto.randomUUID()}).error)
 assert.ok(db.dispatch('cash',{...cash,request:crypto.randomUUID()}).error)
})
test('bank deposits by UPI and card can clear independently',()=>{
 const {bankLines}=require('../build/shared/closingReview')
 const v={purchases:{docs:[],lines:[]},cash:[],settlements:[],sales:[{number:'FR/1',draft:{date:day,request:'123',party:null},result:{total:6000,cash:3000,card:2000,upi:1000,due:0}}]}
 const entries=bankLines(v,day)
 assert.deepEqual(entries.map(x=>x.amount),[1000n,2000n])
 assert.notEqual(entries[0].key,entries[1].key)
})
