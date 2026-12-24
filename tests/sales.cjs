const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto')
const {Store}=require('../build/desktop/store')
const {calculate}=require('../build/shared/sales')
const {DatabaseSync}=require('node:sqlite')
const password='test-owner-021345'
const item={sku:'P001',name:'Sample',category:'Pesticide',unit:'kg',barcode:'',technical:'',manufacturer:'',hsn:'1234',buy:'70',sell:'100',minimum:'2'}
const cust={code:'F01',name:'Test farmer',kind:'Farmer',phone:'',village:'Demo',mandal:'',address:'',gstin:'',credit:'150'}
const line=(opts={})=>({lot:1,quantity:'1',rate:'100',discount:'0',gst:'0',...opts})
const sale=(opts={})=>({request:crypto.randomUUID(),period:2025,date:'2025-10-01',party:1,series:'PR',tax:'Local',place:'36 Telangana',inclusive:true,round:false,discount:'0',cash:'100',upi:'0',card:'0',lines:[line()],...opts})
function setup(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'shopdesk-sale-')),file=path.join(dir,'db.sqlite'),db=new Store(file)
 t.after(()=>{db.close();fs.rmSync(dir,{recursive:true,force:true})})
 const ok=(...args)=>{const r=db.dispatch(...args);assert.ok(!r.error,r.error);return r.view}
 const reject=d=>assert.ok(db.dispatch('sale',d).error)
 ok('setup',{shop:'Demo',name:'owner',password})
 ok('year',{start:2025});ok('party',cust);ok('product',{...item,extra:{gst:'0'}});ok('business',{address:'Demo',phone:'',gstin:'36ABCDEFGHIJKLM'})
 for(const [i,number] of ['A','B','C'].entries()){
  ok('lot',{number,product:1,made:'2025-06-01',expiry:i===2?'2025-08-01':'2027-08-01'})
  ok('move',{request:crypto.randomUUID(),lot:i+1,period:2025,kind:'Opening',reason:'Fixture',quantity:'5'})
 }
 return {db,file,ok,reject,state:()=>ok('status')}
}
test('exact multiplication, proportional discount, signed rounding and tender sum',()=>{
 const r=calculate(sale({lines:[line({rate:'1.005'}),line({lot:2,rate:'2',quantity:'1.5',discount:'0.01'})],discount:'0.50',round:true,cash:'1',card:'1',upi:'1'}))
 assert.equal(r.gross,401);assert.equal(r.discount,51);assert.equal(r.before,350);assert.equal(r.rounding,50);assert.equal(r.due,100)
 assert.equal(r.lines.reduce((n,l)=>n+l.share,0),50)
 assert.equal(calculate(sale({discount:'0.49',round:true})).rounding,49)
 assert.equal(calculate(sale({discount:'0.51',round:true})).rounding,-49)
})
test('tax calculation, state consistency and inclusive price',t=>{
 const {ok,reject}=setup(t)
 const local=sale({tax:'Local',place:'37 Demo',lines:[line({gst:'18',rate:'118'})],cash:'118'})
 reject(local)
 ok('product',{...item,id:1,extra:{gst:'18'}})
 ok('business',{address:'Example',phone:'',gstin:'37ABCDEFGHIJKLM'})
 reject({...local,place:'29 Demo'});reject({...local,inclusive:false});reject({...local,tax:'None'});reject({...local,lines:[line({gst:'5',rate:'118'})],cash:'118'})
 const v=ok('sale',local).sales[0].result
 assert.deepEqual([v.base,v.cg,v.sg,v.ig,v.total],[10000,900,900,0,11800])
 const i=ok('sale',sale({tax:'Interstate',place:'29 Demo',inclusive:true,cash:'118',lines:[line({rate:'118',gst:'18'})]})).sales[0].result
 assert.deepEqual([i.base,i.cg,i.sg,i.ig,i.total],[10000,0,0,1800,11800])
})
test('one stock effect, sequential numbering, retries and stable reprints',t=>{
 const {ok,reject,state}=setup(t)
 const a=sale({cash:'50',upi:'20',card:'30'})
 ok('sale',a);ok('sale',a);reject({...a,cash:'40'})
 assert.equal(state().inventory.moves.length,4)
 ok('product',{...item,id:1,name:'Changed'})
 ok('party',{...cust,id:1,name:'New name'})
 const v=ok('sale',sale())
 assert.equal(v.sales[1].details[0].name,'Sample');assert.equal(v.sales[1].customer,'Test farmer')
 assert.equal(v.sales[0].number,'PR/2025/000002')
 assert.equal(ok('sale',sale({series:'PW'})).sales[0].number,'PW/2025/000001')
})
test('reject expired lots, duplicate batches, invalid payments, over-discounts, wrong year and insufficient stock',t=>{
 const {reject,state,ok}=setup(t)
 for(const patch of [{lines:[line({lot:3})]},{lines:[line(),line()]},{cash:'101'},{party:null,cash:'1'},{discount:'100'},{date:'2024-05-01'},{series:'FR'},{lines:[line(),line({lot:2,quantity:'6'})],cash:'700'}])reject(sale(patch))
 assert.equal(state().inventory.moves.length,3);assert.equal(state().sales.length,0)
 assert.equal(ok('sale',sale()).sales[0].seq,1)
 ok('logout');reject(sale());assert.equal(state().sales,undefined)
})
test('credit check includes prior sale and latest opening',t=>{
 const {ok,reject}=setup(t)
 ok('opening',{party:1,period:2025,revision:1,side:'Debit',amount:'50',reason:'fixture'})
 ok('sale',sale({cash:'0'}));reject(sale({cash:'99.99'}))
 ok('sale',sale({party:null}))
})
test('forced failure after invoice insert rolls back movement and header',t=>{
 const {file,reject,state}=setup(t)
 const db=new DatabaseSync(file)
 db.exec("CREATE TRIGGER fail BEFORE INSERT ON sale_moves BEGIN SELECT RAISE(ABORT,'test'); END");db.close()
 reject(sale())
 const x=new DatabaseSync(file)
 assert.equal(x.prepare('SELECT count(*) n FROM sales').get().n,0)
 assert.equal(x.prepare('SELECT count(*) n FROM moves').get().n,3);x.close()
})
test('restore sales, payments, history and linked stock without reposting',t=>{
 const {ok}=setup(t)
 ok('sale',sale({upi:'10',cash:'50'}))
 const file=ok('backup').backups[0]
 ok('sale',sale())
 assert.equal(ok('preview',{file,password}).preview.sales,1)
 const r=ok('restore',{confirm:'RESTORE',password})
 assert.equal(r.inventory.moves.length,4);assert.equal(r.sales[0].result.due,4000)
 assert.equal(r.sales.length,1)
})

test('phone customer is atomic and replay safe, and full Aadhaar numbers are refused',t=>{
 const {ok,reject,state}=setup(t)
 const newCustomer={name:'Sample grower',phone:'+91 90000 00123',village:'Demo'}
 const d=sale({party:null,newCustomer,cash:'0'})
 reject({...d,lines:[line({quantity:'99'})]})
 assert.equal(state().book.people.length,1)
 reject({...d,customerIdNumber:'234567890123'})
 const v=ok('sale',d)
 const id=v.sales[0].draft.party
 assert.equal(v.book.people.find(p=>p.id===id).phone,'9000000123')
 assert.ok(!JSON.stringify(v.sales).includes('9000000123'))
 assert.equal(ok('sale',d).book.people.length,2)
 reject({...d,request:crypto.randomUUID(),newCustomer:{...newCustomer,phone:'09000000123'}})
 assert.equal(state().sales.length,1)
})

test('a full ID saved earlier stays protected, moves with backups and follows a password change',t=>{
 const {db,ok,file}=setup(t),number='234567890123'
 ok('party',{...cust,id:1,extra:{father:'Example'}})
 db.recovery.storeId(1,number)
 assert.equal(db.recovery.readId(1),number)
 assert.ok(!JSON.stringify(ok('status')).includes(number))
 assert.ok(db.dispatch('party',{...cust,id:1,extra:{aadhaarTail:'9999'}}).error)
 const backup=ok('backup').backups[0],next='next-owner-password'
 ok('password',{old:password,password:next})
 assert.equal(db.recovery.readId(1),number)
 ok('logout');assert.throws(()=>db.recovery.readId(1))
 ok('login',{name:'owner',password:next})
 ok('preview',{file:backup,password})
 ok('restore',{confirm:'RESTORE',password:next})
 assert.equal(db.recovery.readId(1),number)
 for(const f of [file,file+'-wal'])if(fs.existsSync(f))assert.ok(!fs.readFileSync(f).includes(Buffer.from(number)))
})

test('different customers without phone numbers can be created on sale',t=>{
 const {ok,state,reject}=setup(t)
 for(const name of ['Test one','Test two'])ok('sale',sale({party:null,newCustomer:{name,village:'Demo',phone:''}}))
 assert.equal(state().book.people.length,3)
 reject(sale({party:null,newCustomer:{name:'Invalid',village:'Demo',phone:'123'}}))
})

test('Telangana GSTIN and Andhra Pradesh destination require consistent treatment',()=>{
 const {localPlace,supplyIssue}=require('../build/shared/sales')
 const shop='36ABCDEFGHIJKLM'
 assert.equal(localPlace(shop),'36 Telangana')
 assert.match(supplyIssue(shop,'Local','37 Andra Pradesh'),/IGST/)
 assert.equal(supplyIssue(shop,'Interstate','37 Andhra Pradesh'),'')
 assert.equal(supplyIssue(shop,'Local','36 Telangana'),'')
 assert.match(supplyIssue(shop,'Interstate','36 Telangana'),/CGST/)
})

test('legacy display numbering keeps stable financial-year and settlement keys',()=>{
 const {seriesBases,displayBills,billNumber}=require('../build/shared/billing')
 const bases=seriesBases(['SV/FR/120','SV/FR/118','SV/PR/240','SR/FR/300'])
 const view={profile:{billing:bases},sales:[1,2].map(seq=>({draft:{series:'FR'},seq,number:'FR/2026/00000'+seq})),settlements:[{input:{invoice:'FR/2026/000002'}}]}
 displayBills(view)
 assert.deepEqual(view.sales.map(s=>s.number),['FR/121','FR/122'])
 assert.equal(view.settlements[0].input.invoice,'FR/122')
 assert.equal(view.sales[1].internalNumber,'FR/2026/000002')
 assert.equal(billNumber(bases,'FR',3),'FR/123')
 assert.equal(billNumber(bases,'PR',1),'PR/241')
})

test('retail revision keeps number, replaces stock once and rejects stale or invalid changes',t=>{
 const {ok,reject,state}=setup(t)
 const first=sale(),second=sale()
 ok('sale',first);ok('sale',second)
 const edit={...first,revision:0,lines:[line({quantity:'3'})],cash:'300'}
 reject({...edit,lines:[line({quantity:'6'})],cash:'600'})
 assert.equal(state().sales.length,2)
 ok('sale',edit);reject({...edit,cash:'290'})
 const v=state(),s=v.sales.find(x=>x.draft.request===first.request)
 assert.equal(s.seq,1);assert.equal(s.result.total,30000);assert.equal(s.versions.length,1)
 assert.equal(v.inventory.moves.filter(m=>m.kind==='Decrease').reduce((n,m)=>n+m.quantity,0),4000)
 const file=ok('backup').backups[0]
 ok('preview',{file,password});ok('restore',{confirm:'RESTORE',password})
 assert.equal(state().sales.find(x=>x.seq===1).result.total,30000)
})

test('mixed GST fertilizer charges, discounts and cash plus UPI balance to the paise',()=>{
 const d=sale({series:'FR',lines:[line({gst:'5'}),line({lot:2,gst:'18',rate:'300'})],hamali:'5',freight:'4.01',otherCharges:'1',discount:'2',cash:'200',upi:'208',round:true})
 const r=calculate(d)
 assert.deepEqual(r.lines.map(x=>x.total),[10200,30601])
 assert.equal(r.due,0);assert.equal(r.rounding,-1)
 assert.equal(r.base+r.cg+r.sg+r.ig+r.rounding,r.total)
 assert.throws(()=>calculate({...d,series:'SR'}))
})
test('sale before receipt, village edit, matching, partial receipt and backup restore',t=>{
 const {db,ok,reject,state}=setup(t)
 ok('party',{...cust,code:'S1',kind:'Supplier',credit:''})
 reject(sale({allowShortage:true,lines:[line({lot:3})]}))
 const d=sale({lines:[line({lot:-1,quantity:'4'})],cash:'400',missingVillage:'New village'})
 reject(d)
 const v=ok('sale',{...d,allowShortage:true})
 assert.equal(v.book.people.find(p=>p.id===1).village,'New village')
 const lot=v.sales[0].draft.lines[0].lot
 assert.equal(v.sales[0].details[0].batch,'')
 const qty=id=>state().inventory.moves.filter(m=>m.lot===id).reduce((s,m)=>s+(m.kind==='Decrease'?-1:1)*m.quantity,0)
 assert.equal(qty(lot),-4000)
 const receipt=(id,ref,quantity)=>ok('purchase',{period:2025,party:2,kind:'Receipt',ref,date:'2025-10-02',request:crypto.randomUUID(),note:'',lines:[{source:null,amount:'0',quantity,lot:id}]})
 receipt(lot,'R1','1')
 assert.equal(qty(lot),-3000)
 ok('lot',{product:1,number:'INCOMING',made:'',expiry:''})
 const source=state().inventory.lots.find(b=>b.number==='INCOMING').id
 receipt(source,'R2','6')
 const match=quantity=>({kind:'Match',period:2025,source,lot,quantity,request:crypto.randomUUID()})
 assert.ok(db.dispatch('move',match('4')).error)
 ok('move',match('1'));assert.equal(qty(lot),-2000)
 ok('move',match('2'));assert.equal(qty(lot),0);assert.equal(qty(source),3000)
 const file=ok('backup').backups[0]
 ok('preview',{file,password});ok('restore',{confirm:'RESTORE',password})
 assert.equal(qty(lot),0);assert.equal(qty(source),3000)
})

test('confirmed sale rates persist separately by price type and exclude adjustments',t=>{
 const {ok,reject,state}=setup(t)
 const product=()=>state().inventory.products.find(p=>p.id===1)
 const data=()=>state().masters.details.find(m=>m.kind==='product'&&m.id===1).data
 const first=sale({lines:[line({rate:'134.125'})],round:true,discount:'4',cash:'130'})
 ok('sale',first)
 assert.equal(product().sell,134125)
 assert.equal(product().buy,70000)
 ok('sale',sale({series:'PW',lines:[line({lot:2,rate:'89.50'})],cash:'89.50'}))
 assert.equal(data().wholesale,'89.5');assert.equal(data().gst,'0')
 assert.equal(product().sell,134125)
 reject(sale({lines:[line({rate:'500',quantity:'9'})]}))
 ok('sale',sale({date:'2025-09-01',lines:[line({lot:2,rate:'80'})],cash:'80'}))
 assert.equal(product().sell,134125)
 ok('sale',{...first,revision:0,lines:[line({rate:'145'})],cash:'141'})
 assert.equal(product().sell,145000)
 const next=sale({lines:[line({rate:'155'})],cash:'155'})
 ok('sale',next)
 ok('sale',{...first,revision:1,lines:[line({rate:'150'})],cash:'146'})
 assert.equal(product().sell,155000)
 assert.equal(data().wholesale,'89.5')
 const file=ok('backup').backups[0]
 ok('preview',{file,password});ok('restore',{confirm:'RESTORE',password})
 assert.equal(product().sell,155000);assert.equal(data().wholesale,'89.5')
})

test('previous balance excludes the edited sale and accounts for later collections and reversals',()=>{
 const {supplierAccount}=require('../build/shared/payables')
 const v={book:{entries:[{party:1,side:'Debit',amount:2000},{party:1,side:'Debit',amount:3000}]},purchases:{docs:[],lines:[]},
 sales:[{number:'A',draft:{party:1},result:{due:10000}},{number:'B',draft:{party:1},result:{due:5000}}],
 settlements:['Collect','Return','Refund'].map((kind,i)=>({input:{kind,invoice:'A'},value:[4000,2000,500][i]}))}
 assert.equal(supplierAccount(v,1,'B').due,-7500n)
 assert.equal(supplierAccount(v,1).due,-12500n)
 assert.equal(supplierAccount(v,2).due,0n)
})

test('sales entry collection splits opening and oldest invoices, rolls back and restores',t=>{
 const {ok,state,reject}=setup(t)
 const {collectionPlan}=require('../build/shared/collection')
 const {supplierAccount}=require('../build/shared/payables')
 const {ledger,journal}=require('../build/shared/cash')
 const {report}=require('../build/shared/reports')
 ok('opening',{party:1,period:2025,revision:1,side:'Debit',amount:'20',reason:'Verified opening'})
 ok('sale',sale({cash:'40'}));ok('sale',sale({cash:'60'}))
 const d=sale({cash:'80'}),plan=collectionPlan(state(),1,d.date,9500)
 assert.equal(plan.limit,12000)
 assert.deepEqual(plan.parts.map(p=>p.value),[2000,6000,1500])
 d.collection={amount:9500,method:'UPI',parts:plan.parts}
 reject({...d,collection:{...d.collection,amount:12001}})
 reject({...d,lines:[line({lot:3})]})
 assert.equal(state().cash.length,0);assert.equal(state().settlements.length,0)
 ok('sale',d);ok('sale',d)
 const verify=v=>{
  assert.equal(v.settlements.length,2);assert.equal(v.cash.length,1)
  assert.equal(supplierAccount(v,1).due,-4500n)
  const j=journal(v,d.date)
  assert.equal(ledger(v,j.lines,1).net,4500n)
  assert.equal(j.bankEnd,9500n)
  assert.equal(report(v,false).total.received,27500n)
 }
 verify(state())
 reject({...d,request:crypto.randomUUID()})
 const file=ok('backup').backups[0]
 ok('preview',{file,password});verify(ok('restore',{confirm:'RESTORE',password}))
})

test('saved costs survive rate changes, edits and recovery and verification detects header drift',t=>{
 const {ok,file,db}=setup(t)
 const first=sale()
 assert.equal(ok('sale',first).sales[0].details[0].costRate,'70')
 const raw=new DatabaseSync(file)
 try{
  raw.exec('UPDATE products SET buy=90000')
  const edited=ok('sale',{...first,revision:0,lines:[line({rate:'110'})],cash:'110'})
  assert.equal(edited.sales[0].details[0].costRate,'70')
  const both=ok('sale',sale())
  assert.deepEqual(both.sales.map(x=>x.details[0].costRate),['90','70'])
  assert.match(ok('check').verification,/2 sales/)
  const backup=ok('backup').backups[0]
  ok('preview',{file:backup,password})
  assert.deepEqual(ok('restore',{password,confirm:'RESTORE'}).sales.map(x=>x.details[0].costRate),['90','70'])
  raw.exec('UPDATE sales SET due=1 WHERE seq=1')
  assert.match(db.dispatch('check').error,/mismatch in sales/)
  assert.equal(raw.prepare('SELECT due FROM sales WHERE seq=1').get().due,1)
 }finally{raw.close()}
})
test('prior closing includes unpaid sales and latest opening once, rejects stale carry',t=>{
 const {ok,db}=setup(t)
 ok('opening',{party:1,period:2025,revision:1,side:'Debit',amount:'10',reason:'initial'})
 ok('opening',{party:1,period:2025,revision:2,side:'Debit',amount:'20',reason:'corrected'})
 ok('sale',sale({cash:'70'}))
 assert.equal(ok('year',{start:2026}).priorClosing[1],'5000')
 const entry={party:1,period:2026,revision:1,side:'Debit',amount:'50',reason:'previous closing',closing:'5000'}
 assert.ok(db.dispatch('opening',{...entry,closing:'3000'}).error)
 assert.equal(ok('opening',entry).book.entries[0].amount,5000)
 assert.ok(db.dispatch('opening',entry).error)
})

test('village payment applies once across opening and invoice, preserves balances on restore',t=>{
 const {ok,db,state}=setup(t)
 const {collectionPlan}=require('../build/shared/collection')
 const {journal,ledger}=require('../build/shared/cash')
 ok('opening',{party:1,period:2025,revision:1,side:'Debit',amount:'20',reason:'Prior dues'})
 ok('sale',sale({cash:'40'}))
 const date='2025-11-01'
 const parts=collectionPlan(state(),1,date,5000).parts
 assert.deepEqual(parts.map(x=>x.value),[2000,3000])
 const payment={request:crypto.randomUUID(),kind:'Collection',period:2025,customer:1,method:'UPI',date,amount:5000,parts,note:'Route 1'}
 assert.ok(db.dispatch('cash',{...payment,amount:9000}).error)
 assert.ok(db.dispatch('cash',{...payment,parts:parts.slice(1)}).error)
 const v=ok('cash',payment)
 assert.equal(ledger(v,journal(v,date).lines,1).net,3000n)
 assert.equal(journal(v,date).bankEnd,5000n)
 assert.ok(db.dispatch('cash',payment).error)
 assert.ok(db.dispatch('cash',{...payment,request:crypto.randomUUID()}).error)
 ok('check')
 const file=ok('backup').backups[0]
 ok('preview',{file,password})
 const saved=ok('restore',{password,confirm:'RESTORE'})
 assert.equal(collectionPlan(saved,1,date,0).limit,3000)
 assert.equal(journal(saved,date).bankEnd,5000n)
})
test('CGST and SGST always match, and the bill total never moves',()=>{
 const cases=[];for(const gst of ['5','12','18','28','0.25'])for(const rate of ['266.50','1350','450','0.07','99.99','1234.57'])for(const inclusive of [true,false])cases.push(sale({inclusive,discount:'0',lines:[line({gst,rate,quantity:'3'})]}))
 for(const d of cases){
  const a=calculate({...d,cash:'0'},1),b=calculate({...d,cash:'0'}),l=b.lines[0]
  assert.equal(l.cg,l.sg);assert.equal(l.base+l.cg+l.sg,l.total)
  if(d.inclusive)assert.equal(a.total,b.total);else assert.ok(Math.abs(a.total-b.total)<=1)
 }
 const x=calculate(sale({lines:[line({gst:'5',rate:'1350'})],cash:'1350'})).lines[0]
 assert.deepEqual([x.base,x.cg,x.sg],[128572,3214,3214])
})
test('bills and credit notes saved under the earlier rounding still open, back up, restore and take returns',t=>{
 const {db,file,ok,state}=setup(t)
 ok('product',{...item,id:1,extra:{gst:'5'}})
 const s=ok('sale',sale({lines:[line({gst:'5',rate:'266.50',quantity:'4'}),line({lot:2,gst:'5',rate:'1350'})],cash:'2416'})).sales[0]
 // Rewrite the bill the way version 0.19.2 saved it.
 const old={...s,result:calculate(s.draft,1)};delete old.rule
 assert.notDeepEqual(old.result,s.result)
 const raw=new DatabaseSync(file);raw.prepare('UPDATE sales SET snapshot=? WHERE number=?').run(JSON.stringify(old),s.number);raw.close()
 const back=()=>{const f=ok('backup').backups[0];ok('preview',{file:f,password});const v=ok('restore',{confirm:'RESTORE',password});if(v.preferences.numbers.confirm)ok('numbers',{period:2025,last:{}});return v}
 assert.deepEqual(back().sales[0].result,old.result)
 const give=(revision,count)=>ok('settle',{invoice:s.number,request:crypto.randomUUID(),revision,kind:'Return',date:'2025-10-02',note:'Fixture',method:'',amount:'',quantities:[count,'0']})
 let v=give(0,'1');assert.equal(v.settlements[0].value,26650)
 // The first credit note as the earlier version rounded it: one paisa more.
 const {plan}=require('../build/shared/settlement'),first=v.settlements[0],calc=plan(old,[],first.input,false,1)
 assert.equal(calc.value,26651)
 const early={number:first.number,input:first.input,...calc,movements:first.movements}
 {const d=new DatabaseSync(file);d.prepare('UPDATE sale_events SET snapshot=? WHERE number=?').run(JSON.stringify(early),first.number);d.close()}
 v=back();assert.equal(v.settlements[0].value,26651)
 v=give(1,'3');assert.equal(v.settlements[1].value,79949);assert.equal(v.settlements.reduce((n,e)=>n+e.value,0),106600)
 for(const k of ['base','cg','sg'])assert.equal(v.settlements.reduce((n,e)=>n+e.parts[0][k],0),old.result.lines[0][k])
 back();assert.equal(state().settlements.length,2)
})
