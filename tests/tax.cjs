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
const {gstReport}=require('../build/shared/tax')
function fixture(t){
 const s=setup(t)
 s.buy(doc('Receipt','dc'))
 s.buy(doc('Bill','bill',[line(1,'10','118')]))
 const books={base:10000,cg:900,sg:900,ig:0}
 const input={period:2025,request:crypto.randomUUID(),revision:0,document:2,gstin:'37ABCDEFGHIJKLM',note:'Checked',books,portal:{...books,sg:899}}
 return {...s,input}
}
test('purchase difference, corrections, replay, tax snapshot and financial year isolation',t=>{
 const {ok,db,state,input}=fixture(t)
 assert.equal(gstReport(state(),'').purchases[0].state,'Tax pending')
 ok('tax',input);ok('tax',input)
 assert.deepEqual(gstReport(state(),'').purchases[0].diff,[0n,0n,1n,0n])
 assert.ok(db.dispatch('tax',{...input,request:crypto.randomUUID()}).error)
 ok('tax',{...input,revision:1,request:crypto.randomUUID(),portal:input.books})
 const file=ok('backup').backups[0]
 ok('year',{start:2026});assert.equal(state().tax.length,0)
 assert.equal(ok('preview',{file,password}).preview.tax,2)
 const v=ok('restore',{confirm:'RESTORE',password})
 assert.equal(gstReport(v,'2025-09').purchases[0].state,'Amounts match')
 assert.equal(gstReport(v,'2025-10').purchases.length,0)
})
test('reject wrong totals, receipts, mixed taxes, unsigned and wrong year reviews',t=>{
 const {db,ok,input}=fixture(t)
 for(const x of [{period:2026},{document:1},{gstin:''},{books:{...input.books,ig:1,sg:899}},{books:{...input.books,sg:1}}])assert.ok(db.dispatch('tax',{...input,...x}).error)
 ok('logout');assert.ok(db.dispatch('tax',input).error)
})
test('supplier return reduces reviewed input once',t=>{
 const {buy,ok,input}=fixture(t)
 ok('tax',input)
 buy(doc('Return','ret',[line(2,'10','118')]))
 const v=ok('tax',{...input,request:crypto.randomUUID(),document:3})
 assert.deepEqual(gstReport(v,'').input,[0n,0n,0n,0n])
})
test('month of credit uses original HSN, unit, rate and taxes with signed rounding',()=>{
 const part={base:9999,cg:0,sg:0,ig:1800}
 const v={purchases:{docs:[],lines:[]},tax:[],book:{people:[]},sales:[{number:'A',customer:'Demo',customerGST:'',details:[{hsn:'1234',unit:'kg'}],draft:{date:'2025-05-01',tax:'Interstate',lines:[{quantity:'2',gst:'18'}]},result:{...part,total:11800,rounding:1,lines:[part]}}],
 settlements:[{number:'CN',value:11800,rounding:1,input:{invoice:'A',date:'2025-06-01',kind:'Return'},parts:[{...part,index:0,units:2000}]}]}
 const r=gstReport(v,'2025-06')
 assert.equal(r.sales[0].round,-1n);assert.equal(r.hsn[0].qty,-2000n);assert.equal(r.output[3],-1800n)
 assert.deepEqual(r.difference,[0n,0n,0n,0n]);assert.deepEqual(gstReport(v,'').output,r.difference)
})

require('node:test')('Offline GST checks and UPI links',()=>{
 const {validGST,paymentUri,issues}=require('../build/shared/invoiceChecks')
 const assert=require('node:assert/strict')
 assert.ok(validGST('27AAPFU0939F1ZV'))
 assert.ok(!validGST('27AAPFU0939F1ZA'))
 assert.equal(paymentUri('demo@upi','Demo',0,'FR/1'),'')
 assert.equal(paymentUri('bad','Demo',100,'FR/1'),'')
 assert.equal(paymentUri('demo@upi','A & B',12345,'FR/1'),'upi://pay?pa=demo%40upi&pn=A%20%26%20B&am=123.45&cu=INR&tn=Invoice%20FR%2F1')
 const flags=issues({gstin:'27AAPFU0939F1ZV',draft:{tax:'Local',place:'36 Telangana',lines:[{}]},details:[{}]})
 assert.ok(flags.some(x=>x.includes('HSN'))&&flags.some(x=>x.includes('IGST')))
})
