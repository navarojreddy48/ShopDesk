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
test('partial allocation and multiple DCs, purchase returns and supplier payments',t=>{
 const {ok,buy,stock,due,reject}=setup(t)
 ok('opening',{party:1,period:2025,revision:1,side:'Credit',amount:'50.25',reason:'prior'})
 buy(doc('Receipt','dc1'));buy(doc('Receipt','dc2',[line(null,'3.125','0',2)]))
 assert.equal(stock(),10000);assert.equal(stock(2),3125);assert.equal(due(),5025n)
 buy(doc('Bill','b1',[line(1,'6','60.01')]))
 buy(doc('Bill','b2',[line(1,'4','40'),line(2,'3.125','31.25',2)]))
 assert.equal(stock(),10000);assert.equal(due(),18151n)
 reject(doc('Bill','b3',[line(1,'1','10')]))
 buy(doc('Return','r1',[line(3,'2','20.01')]))
 assert.equal(stock(),8000);assert.equal(due(),16150n)
 buy(doc('Payment','p1',[line(null,'0','150.01',null)]))
 assert.equal(due(),1149n);assert.equal(stock(),8000)
 reject(doc('Return','r2',[line(3,'4','40.01')]))
 reject(doc('Return','r2',[line(3,'5','40')]))
 assert.match(ok('check').verification,/purchase documents/)
 assert.equal(ok('year',{start:2026}).priorClosing[1],'-1149')
 ok('opening',{party:1,period:2026,side:'Credit',revision:1,amount:'11.49',closing:'-1149',reason:'Prior closing'})
 assert.equal(due(),1149n)
})
test('unbilled returns consume eligibility and never issue a credit',t=>{
 const {buy,reject,stock,due}=setup(t)
 buy(doc('Receipt','01'));reject(doc('Return','1',[line(1,'4','10')]))
 buy(doc('Return','1',[line(1,'4')]))
 assert.equal(stock(),6000);assert.equal(due(),0n)
 reject(doc('Bill','2',[line(1,'7','1')]))
 buy(doc('Bill','2',[line(1,'6','0.01')]))
 assert.equal(due(),1n)
})
test('duplicates, stale year, wrong party, source, unauthorized access and retries',t=>{
 const {ok,buy,reject,stock,db}=setup(t)
 const a=doc('Receipt','DC1');buy(a);buy(a);assert.equal(stock(),10000)
 reject({...a,ref:'DC2'});reject(doc('Receipt',' dc1 '));reject(doc('Receipt','DC2',[line()],3))
 reject(doc('Bill','B1',[line(1,'2','100')],2));reject(doc('Bill','B1',[line(1,'2','100',2)]))
 reject({...doc('Bill','B1',[line(1,'1','10')]),date:'2025-04-01'})
 reject({...doc('Receipt','DC3'),date:'2026-04-01'})
 buy(doc('Bill','B1',[line(1,'1','1')]))
 reject(doc('Bill','b1',[line(1,'1','1')]))
 assert.ok(db.dispatch('party',{...supplier,id:1,kind:'Customer'}).error)
 ok('year',{start:2026});reject(doc('Receipt','D'));ok('logout');reject(doc('Receipt','D'))
})
test('invalid second line or insufficient stock rolls back every effect',t=>{
 const {buy,reject,state,stock,ok}=setup(t)
 reject(doc('Receipt','D',[line(),line(null,'1','0',999)]))
 assert.equal(state().purchases.docs.length,0);assert.equal(stock(),0)
 buy(doc('Receipt','D'));ok('move',{lot:1,period:2025,kind:'Decrease',quantity:'9',request:crypto.randomUUID(),reason:'count'})
 reject(doc('Return','R',[line(1,'2')]))
 assert.equal(state().purchases.docs.length,1);assert.equal(stock(),1000)
})
test('all years restore without replaying inventory twice',t=>{
 const {ok,buy,stock,due,state}=setup(t)
 buy(doc('Receipt','D'));buy(doc('Bill','B',[line(1,'8','80')]))
 buy(doc('Return','R',[line(2,'1','10')]))
 ok('year',{start:2026});buy({...doc('Receipt','D'),date:'2026-05-01',period:2026})
 const file=ok('backup').backups[0]
 ok('year',{start:2025});buy(doc('Return','R2',[line(2,'1','10')]))
 assert.equal(ok('preview',{file,password}).preview.purchases,4)
 ok('restore',{confirm:'RESTORE',password})
 assert.equal(stock(),10000);ok('year',{start:2025});assert.equal(stock(),9000)
 assert.equal(due(),7000n);assert.equal(state().purchases.docs.length,3)
})
test('older backup cannot erase purchase data',t=>{
 const {db,buy,file,state}=setup(t)
 buy(doc('Receipt','D'))
 const other=new DatabaseSync(file),identity=other.prepare('SELECT identity FROM profile').get().identity;other.close()
 const snap={schema:5,identity,shop:'Demo',owner:'owner',created:new Date().toISOString(),business:{address:'',gstin:'',phone:''},years:[],active:null,staging:[],events:[],inventory:{products:[],lots:[],moves:[]},book:{people:[],entries:[]}}
 const k=crypto.scryptSync(password,'ShopDesk-v3:'+identity,32,{N:32768,r:8,p:2,maxmem:64*1024*1024}),iv=crypto.randomBytes(12)
 const cipher=crypto.createCipheriv('aes-256-gcm',k,iv);cipher.setAAD(Buffer.from(identity))
 const data=Buffer.concat([cipher.update(JSON.stringify(snap)),cipher.final()])
 const target=file+'.shopdesk'
 fs.writeFileSync(target,Buffer.concat([Buffer.from(identity),iv,cipher.getAuthTag(),data]))
 assert.match(db.dispatch('external',{password},target).error,/lacks purchase/)
 assert.equal(state().purchases.docs.length,1)
})

test('bill edits replace allocations and totals without adding stock, stale or linked edits roll back',t=>{
 const {buy,reject,state,stock,due,ok}=setup(t)
 const receipt=doc('Receipt','dc-a')
 const dc=buy(receipt).purchases.docs[0]
 const bill=doc('Bill','inv-a',[line(1,'10','100')])
 const old=buy(bill).purchases.docs[1]
 reject({...receipt,previous:dc.fingerprint,lines:[line(null,'12')]})
 reject({...bill,previous:old.fingerprint,lines:[line(1,'11','125')]})
 assert.equal(due(),10000n)
 const revised={...bill,previous:old.fingerprint,lines:[line(1,'7','82')]}
 const v=buy(revised)
 assert.equal(due(),8200n);assert.equal(stock(),10000)
 assert.equal(v.purchases.docs.length,2)
 reject({...revised,note:'stale'})
 const l=v.purchases.lines.find(l=>l.document===old.id)
 buy(doc('Return','ret-a',[line(l.id,'1','5')]))
 reject({...revised,previous:v.purchases.docs[1].fingerprint,note:'linked'})
 const file=ok('backup').backups[0]
 ok('preview',{file,password});ok('restore',{confirm:'RESTORE',password})
 assert.equal(due(),7700n);assert.equal(stock(),9000)
})
test('unallocated receipt edits replace quantity',t=>{
 const {buy,stock}=setup(t)
 const receipt=doc('Receipt','dc-a')
 const dc=buy(receipt).purchases.docs[0]
 buy({...receipt,previous:dc.fingerprint,lines:[line(null,'4')]})
 assert.equal(stock(),4000)
})

test('imported purchase bill copy survives restore without stock or supplier postings',t=>{
 const {ok,stock,due,state}=setup(t)
 const copy={period:2025,id:'original-42',ref:'PV/FR/109',date:'2025-07-01',party:'Sample supplier',lines:[{item:'Seed / A',qty:'2',rate:'10',amount:'20.00'}]}
 ok('billCopy',copy)
 const changed={...copy,party:'Corrected supplier'}
 ok('billCopy',changed)
 const file=ok('backup').backups[0]
 ok('preview',{file,password});ok('restore',{confirm:'RESTORE',password})
 assert.deepEqual(state().copies,[changed])
 assert.equal(stock(),0);assert.equal(due(),0n)
})

test('direct receipt creates one unnumbered lot at posting, rolls back invalid lines and supports billing',t=>{
 const {buy,state,reject,due,stock}=setup(t)
 const loose={...line(null,'3','0',null),unbatched:1}
 reject(doc('Receipt','bad',[loose,loose]))
 assert.equal(state().inventory.lots.length,2)
 const d=doc('Receipt','loose',[loose])
 buy(d);buy(d);buy(doc('Receipt','more',[loose]))
 const v=state()
 assert.equal(v.inventory.lots.length,3)
 assert.equal(stock(3),6000)
 buy(doc('Bill','invoice',[line(1,'3','30',3)]))
 assert.equal(due(),3000n);assert.equal(stock(3),6000)
 reject(doc('Receipt','wrong',[{...loose,lot:1}]))
})

test('blank batches stay apart by their optional dates and never borrow each other’s dates',t=>{
 const {ok,db,state,buy,stock}=setup(t),lots=()=>state().inventory.lots.filter(l=>/NO BATCH|UNNUMBERED/.test(l.number)).sort((a,b)=>a.id-b.id)
 const blank=(made,expiry)=>({product:1,number:'[NO BATCH]',made,expiry})
 // Either date, both or neither may be given
 ok('lot',blank('2025-01-01','2026-01-01'));ok('lot',blank('','2027-01-01'));ok('lot',blank('2025-02-01',''))
 assert.match(db.dispatch('lot',blank('','2027-01-01')).error,/same dates is already recorded/)
 // Loose stock without dates gets its own batch instead of joining a dated one
 buy(doc('Receipt','LOOSE',[{...line(null,'3','0',null),unbatched:1}]));buy(doc('Receipt','MORE',[{...line(null,'2','0',null),unbatched:1}]))
 const all=lots();assert.deepEqual(all.map(l=>[l.made,l.expiry]),[['2025-01-01','2026-01-01'],['','2027-01-01'],['2025-02-01',''],['','']])
 assert.equal(stock(all[3].id),5000);assert.equal(stock(all[0].id),0);assert.equal(new Set(all.map(l=>l.number)).size,4)
 // A numbered batch needs no dates either
 ok('lot',{product:1,number:'N1',made:'',expiry:''})
 const file=ok('backup').backups[0];ok('preview',{file,password});ok('restore',{confirm:'RESTORE',password})
 assert.deepEqual(lots(),all);assert.equal(stock(all[3].id),5000)
})

test('adjusted bills allocate rounded amounts and restore editable charges',t=>{
 const {ok,buy,reject,state,due}=setup(t)
 buy(doc('Receipt','DC',[line(),line(null,'10','0',2)]))
 const adjustments={hamali:'1',freight:'2',otherCharges:'0.50',discount:'1',discounts:['1','0'],amounts:['11','30'],round:true}
 const bill={...doc('Bill','B1',[line(1,'1','10.75'),line(2,'1','32.25',2)]),adjustments}
 reject({...bill,adjustments:{...adjustments,freight:'5'}})
 buy(bill);assert.equal(due(),4300n)
 const file=ok('backup').backups[0]
 ok('preview',{file,password});ok('restore',{confirm:'RESTORE',password})
 assert.deepEqual(state().purchases.docs.find(d=>d.ref==='B1').adjustments,adjustments)
 assert.equal(due(),4300n)
})

test('direct bill posts stock once, supports corrections, restore and returns',t=>{
 const {ok,buy,reject,stock,state,due}=setup(t)
 const bill={...doc('Bill','DIRECT',[line(null,'4','200')]),directBill:true}
 buy(bill);buy(bill);assert.equal(stock(),4000);assert.equal(due(),20000n)
 const saved=state().purchases.docs[0]
 buy({...bill,previous:saved.fingerprint,lines:[line(null,'5','250')]})
 assert.equal(stock(),5000);assert.equal(due(),25000n)
 const file=ok('backup').backups[0]
 ok('preview',{file,password});ok('restore',{confirm:'RESTORE',password})
 assert.equal(stock(),5000)
 buy(doc('Return','RET',[line(state().purchases.lines[0].id,'1','50')]))
 assert.equal(stock(),4000);assert.equal(due(),20000n)
 reject({...doc('Bill','BAD',[line(null,'3','100'),line(null,'2','20',999)]),directBill:true})
 assert.equal(stock(),4000)
})

test('bill payment split affects supplier, cash book and reports once across edit and restore',t=>{
 const {ok,buy,reject,state,due,stock}=setup(t)
 const payment={cash:2000,upi:3000,card:1000,credit:4000}
 const adjustments={payment,hamali:'0',freight:'0',otherCharges:'0',discount:'0',discounts:['0'],amounts:['100.00'],rates:['50'],round:true}
 const bill={...doc('Bill','DIRECTPAY',[line(null,'2','100')]),directBill:true,adjustments}
 reject({...bill,adjustments:{...adjustments,payment:{...payment,credit:5000}}})
 reject({...bill,adjustments:{...adjustments,rates:['49']}})
 buy(bill);buy(bill)
 assert.equal(due(),4000n);assert.equal(stock(),2000)
 const {journal,ledger}=require('../build/shared/cash')
 const {report}=require('../build/shared/reports')
 const view=state(),j=journal(view,bill.date)
 assert.equal(j.closing,-2000n);assert.equal(j.bankEnd,-4000n);assert.equal(ledger(view,j.lines,1).net,-4000n)
 const totals=report(view,false).total
 assert.equal(totals.bills,10000n);assert.equal(totals.paid,6000n)
 buy({...bill,previous:view.purchases.docs[0].fingerprint,adjustments:{...adjustments,payment:{...payment,cash:3000,credit:3000}}})
 assert.equal(due(),3000n);assert.equal(stock(),2000)
 const file=ok('backup').backups[0]
 ok('preview',{file,password});ok('restore',{confirm:'RESTORE',password})
 assert.equal(due(),3000n);assert.equal(state().purchases.docs[0].adjustments.payment.upi,3000)
 buy(doc('Payment','LATER',[line(null,'0','30',null)]));assert.equal(due(),0n)
})

test('confirmed rates follow latest bill date and survive restore without changing sales price',t=>{
 const {buy,state,ok,reject}=setup(t)
 const bill=(ref,date,rate)=>({...doc('Bill',ref,[line(null,'1',rate)]),date,directBill:true,adjustments:{hamali:'0',freight:'0',otherCharges:'0',discount:'0',round:false,discounts:['0'],amounts:[rate],rates:[rate]}})
 const current=bill('NEW','2025-11-01','23.50')
 buy(current)
 const product=()=>state().inventory.products.find(p=>p.id===1)
 assert.equal(product().buy,23500);assert.equal(product().sell,15000)
 const older=bill('OLD','2025-09-01','11.00')
 older.lines[0].lot=2
 buy(older);assert.equal(product().buy,23500)
 reject({...bill('BAD','2025-12-01','98.00'),party:999});assert.equal(product().buy,23500)
 const amended=bill('NEW','2025-11-01','25.56')
 amended.adjustments.rates=['25.5625']
 buy({...amended,request:current.request,previous:state().purchases.docs.find(d=>d.ref==='NEW').fingerprint})
 assert.equal(product().buy,25563)
 const file=ok('backup').backups[0]
 ok('preview',{file,password});ok('restore',{confirm:'RESTORE',password})
 assert.equal(state().masters.details.find(x=>x.kind==='product'&&x.id===1).exactBuy,'25.5625')
})

test('purchase selling rate updates retail only, once, without changing supplier amount',t=>{
 const {buy,state,due,ok,reject}=setup(t)
 const product=()=>state().inventory.products.find(p=>p.id===1)
 const adjustments={hamali:'0',freight:'0',otherCharges:'0',discount:'0',discounts:['0'],amounts:['100.00'],rates:['10'],sellingRates:['18.125'],round:true}
 const bill={...doc('Bill','RETAIL',[line(null,'10','100')]),directBill:true,adjustments}
 reject({...bill,adjustments:{...adjustments,sellingRates:['-1']}})
 assert.equal(product().sell,15000)
 buy(bill);buy(bill)
 assert.equal(product().sell,18125);assert.equal(product().buy,10000);assert.equal(due(),10000n)
 buy({...doc('Bill','OLDER',[line(null,'10','100',2)]),date:'2025-09-01',directBill:true,adjustments:{...adjustments,sellingRates:['16']}})
 assert.equal(product().sell,18125)
 buy({...bill,previous:state().purchases.docs[0].fingerprint,adjustments:{...adjustments,sellingRates:['20']}})
 assert.equal(product().sell,20000)
 buy({...doc('Bill','BLANK',[line(null,'10','100')]),directBill:true,adjustments:{...adjustments,sellingRates:['']}})
 assert.equal(product().sell,20000)
 const file=ok('backup').backups[0]
 ok('preview',{file,password});ok('restore',{confirm:'RESTORE',password})
 assert.equal(product().sell,20000)
})
