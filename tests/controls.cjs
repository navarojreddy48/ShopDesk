const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{randomUUID}=require('node:crypto')
const {DatabaseSync}=require('node:sqlite')
const {Store}=require('../build/desktop/store')
const {goBack}=require('../build/desktop/upgrades')
const {copyOffsite,copiedToday,offsiteFolder,oldCopies}=require('../build/desktop/offsite')
const {offsiteCopier}=require('../build/desktop/offsiteCopier')
const {supportReport}=require('../build/desktop/support')
const {readEncryption}=require('../build/desktop/machine')
const {ownerChecks,officialProblems}=require('../build/shared/official')
const {journal,ledger}=require('../build/shared/cash')
const {supplierAccount}=require('../build/shared/payables')
const {ageing}=require('../build/shared/ageing')
const password='sample-owner-password',strong='tractor-monsoon-violet-73',today='2026-12-10'
const vault=tag=>({isEncryptionAvailable:()=>true,encryptString:s=>Buffer.from(tag+s),decryptString:b=>{
 const s=Buffer.from(b).toString();if(s[0]!==tag)throw Error('Other Windows account');return s.slice(1)
}})
const person=(code,kind)=>({code,name:'Party '+code,kind,phone:'',village:'Demo',mandal:'',address:'',gstin:'',credit:'',extra:{}})
const sale=(o={})=>({period:2026,date:today,series:'FR',party:1,tax:'Local',inclusive:true,place:'36 Telangana',round:true,discount:'0',cash:'0',upi:'0',card:'0',request:randomUUID(),lines:[{lot:1,quantity:'1',rate:'105',discount:'0',gst:'5.00'}],...o})
const cash=(kind,o={})=>({request:randomUUID(),period:2026,date:today,kind,account:'Cash',amount:10000,note:'Fixture',payment:null,...o})
const settle=(invoice,revision,kind,o={})=>({invoice,request:randomUUID(),revision,kind,date:today,note:'Fixture',method:'',amount:'',quantities:[],...o})
const undo=(v,o={})=>cash('Reversal',{amount:v.amount,account:v.account,reverses:v.request,undoes:v.kind,note:'Entered twice',...o})
function setup(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'shopdesk-controls-')),file=path.join(dir,'w.sqlite')
 const s={dir,file,day:today,db:undefined,
  open(tag='A',version=''){s.db=new Store(file,vault(tag),undefined,version);s.db.now=()=>new Date(s.day+'T10:00:00');return s.db},
  run:(...a)=>s.db.dispatch(...a),
  ok:(...a)=>{const r=s.db.dispatch(...a);assert.equal(r.error,undefined);assert.equal(r.needsReason,undefined);return r.view},
  no:(cmd,data,text)=>{const r=s.db.dispatch(cmd,data);assert.match(r.error||'accepted',text);return r.view},
  login:()=>s.ok('login',{name:'owner',password}),
  restore(file){s.ok('preview',{file,password:s.lock||password});return s.ok('restore',{confirm:'RESTORE',password})}
 }
 t.after(async()=>{await s.db.recovery.running?.catch(()=>{});try{s.db.close()}catch{};fs.rmSync(dir,{recursive:true,force:true})})
 s.open()
 const {ok}=s
 ok('setup',{name:'owner',password,shop:'Demo Shop'});ok('year',{start:2026})
 ok('business',{address:'1 Test Street',gstin:'36AAPFU0939F1ZW',phone:''})
 for(const [sku,hsn] of [['A','3102'],['B','']])ok('product',{sku,name:'Item '+sku,category:'Fertilizer',technical:'',manufacturer:'',hsn,unit:'bag',barcode:'',buy:'80',sell:'105',minimum:'0',extra:{gst:'5.00'}})
 ok('lot',{product:1,number:'GOOD',made:'',expiry:'2027-12-31'})
 ok('lot',{product:1,number:'OLD',made:'',expiry:'2026-12-09'})
 ok('lot',{product:2,number:'NOHSN',made:'',expiry:''})
 for(const lot of [1,2,3])ok('move',{lot,period:2026,kind:'Opening',quantity:'50',reason:'Count',request:randomUUID()})
 for(const [c,k] of [['CUST','Customer'],['SUP','Supplier'],['CUS2','Customer']])ok('party',person(c,k))
 ok('cash',cash('Opening',{date:'2026-04-01',amount:500000}));ok('cash',cash('Opening',{date:'2026-04-01',account:'Bank',amount:900000}))
 return s
}

test('an idle lock hides everything, refuses commands and keeps the session for backups',t=>{
 const s=setup(t),{ok,no,run}=s
 assert.equal(ok('status').preferences.idle,10)
 ok('preferences',{idle:30});assert.equal(s.db.idleMinutes(),30);assert.ok(run('preferences',{idle:7}).error)
 const scope='2026/sale',request=randomUUID(),draft=JSON.stringify({request,time:'2026-12-10T10:00:00Z',values:{a:1}})
 s.db.entryDraft(scope,request,draft)
 assert.equal(s.db.hold('Screen locked after 30 idle minutes'),true);assert.equal(s.db.hold(),false)
 assert.deepEqual(Object.keys(ok('status')).sort(),['first','locked','me','shop'])
 for(const [cmd,data] of [['sale',sale()],['backup'],['party',person('X','Customer')],['restore',{confirm:'RESTORE',password}],['year',{start:2027}]])no(cmd,data,/locked/)
 assert.equal(s.db.signedIn(),false);assert.throws(()=>s.db.entryDraft(scope,request))
 s.db.recovery.due();assert.equal(s.db.recovery.list().length,1)
 no('unlock',{password:'wrong'},/./);assert.equal(ok('status').locked,true)
 const v=ok('unlock',{password});assert.equal(v.me.name,'owner')
 assert.equal(JSON.parse(s.db.entryDraft(scope,request)).request,request)
})
test('a locked screen stays locked after a restart',t=>{
 const s=setup(t),{ok}=s
 ok('access',{mode:'skip',old:password})
 s.db.close();s.open();s.db.openLocal();assert.equal(s.db.signedIn(),true)
 s.db.hold();s.db.close();const raw=new DatabaseSync(s.file);assert.ok(raw.prepare("SELECT 1 FROM app_settings WHERE name='held'").get());raw.close()
 s.open();s.db.openLocal();assert.equal(s.db.signedIn(),false)
 s.login();s.db.close();s.open();s.db.openLocal();assert.equal(s.db.signedIn(),true)
})
test('locked books refuse every dated entry and counted days need a reason',t=>{
 const s=setup(t),{ok,no,run}=s
 const first=sale({date:'2026-10-05'});ok('sale',first)
 no('books',{password:'wrong',through:'2026-10-31'},/./);no('books',{password,through:'2027-01-31'},/already passed/)
 ok('books',{password,through:'2026-10-31'})
 for(const [cmd,data] of [['sale',sale({date:'2026-10-31'})],['cash',cash('Expense',{date:'2026-10-02'})],['settle',settle('FR/2026/000001',0,'Collect',{date:'2026-10-06',method:'Cash',amount:'10'})],
  ['opening',{party:1,period:2026,revision:1,side:'Debit',amount:'5',reason:'x'}],
  ['purchase',{kind:'Bill',ref:'B1',party:2,period:2026,date:'2026-10-20',note:'x',request:randomUUID(),lines:[{source:null,quantity:'1',amount:'80',lot:1}]}],
  // Moving a saved bill out of the locked period would change it too.
  ['sale',{...first,date:'2026-11-05',revision:0}]])no(cmd,data,/Books are locked through 31-10-2026/)
 ok('sale',sale({date:'2026-11-01'}));ok('books',{password,through:''});ok('cash',cash('Expense',{date:'2026-10-02'}))
 const v=ok('status');ok('cash',cash('Count',{amount:Number(journal(v,today).closing)}))
 const r=run('sale',sale());assert.equal(r.needsReason,today);assert.equal(r.view.sales.length,2)
 assert.equal(run('sale',sale({closedReason:'  '})).needsReason,today)
 assert.match(ok('sale',sale({closedReason:'Customer returned after closing'})).events.map(e=>e.action).join('\n'),/closed day 2026-12-10 · Customer returned after closing/)
})
test('a wrong voucher is reversed once, exactly, and both entries stay visible',t=>{
 const s=setup(t),{ok,no}=s
 for(const [kind,account] of [['Expense','Cash'],['Expense','Bank'],['Deposit','Cash'],['Withdrawal','Cash'],['Other receipt','Bank'],['Other payment','Cash']]){
  const before=journal(ok('status'),today),wrong=cash(kind,{account,date:'2026-12-01'})
  ok('cash',wrong)
  for(const bad of [{amount:9999},{account:account==='Cash'?'Bank':'Cash'},{undoes:kind==='Expense'?'Deposit':'Expense'},{date:'2026-11-30'},{reverses:randomUUID()}])no('cash',undo(wrong,bad),/./)
  const v=ok('cash',undo(wrong)),after=journal(v,today)
  assert.deepEqual([after.closing,after.bankEnd],[before.closing,before.bankEnd],kind+' '+account)
  assert.equal(v.cash.filter(c=>c.request===wrong.request||c.reverses===wrong.request).length,2)
  no('cash',undo(wrong),/already been reversed/)
  no('cash',{...undo(wrong),reverses:v.cash.at(-1).request,undoes:'Expense'},/./)
 }
 const file=ok('backup').backups[0],kept=ok('status').cash;ok('check')
 assert.deepEqual(s.restore(file).cash,kept)
})
test('opening-balance receipts and supplier payments reverse back into the party account',t=>{
 const s=setup(t),{ok,no}=s
 ok('opening',{party:1,period:2026,revision:1,side:'Debit',amount:'500',reason:'Old bill'})
 const due=()=>{const v=ok('status');return ledger(v,journal(v,today).lines,1).net}
 ok('cash',{kind:'Collection',request:randomUUID(),customer:1,period:2026,date:'2026-12-01',method:'Cash',amount:20000,note:'Paid',parts:[{invoice:'',revision:0,value:20000}]})
 assert.equal(due(),30000n)
 const receipt=ok('status').cash.at(-1);assert.equal(receipt.customer,1)
 no('cash',undo(receipt),/must match/)
 ok('cash',undo(receipt,{customer:1}));assert.equal(due(),50000n)
 assert.equal(ageing(ok('status'),today).find(x=>x.p.id===1).net,50000n)
 // Supplier payment
 const doc=(kind,ref,lines,date='2026-12-02')=>({kind,ref,party:2,period:2026,date,note:'x',request:randomUUID(),lines})
 ok('purchase',doc('Receipt','R1',[{source:null,quantity:'10',amount:'0',lot:1}]))
 const got=ok('status').purchases;ok('purchase',doc('Bill','B1',[{source:got.lines.at(-1).id,quantity:'10',amount:'800',lot:1}]))
 const owed=supplierAccount(ok('status'),2).due,pay=doc('Payment','P1',[{source:null,quantity:'0',amount:'300',lot:null}])
 let v=ok('purchase',pay);const d=v.purchases.docs.at(-1),back=cash('Reversal',{amount:30000,reverses:pay.request,undoes:'Supplier payment',supplier:2,payment:d.id})
 no('cash',back,/Assign cash or bank/)
 ok('cash',cash('Supplier method',{date:'2026-12-02',amount:0,payment:d.id}))
 no('cash',{...back,supplier:1},/must match/)
 v=ok('cash',back);assert.equal(supplierAccount(v,2).due,owed);assert.equal(journal(v,today).closing,500000n)
 no('cash',cash('Supplier method',{date:'2026-12-02',amount:0,payment:d.id,account:'Bank'}),/has been reversed/)
 const kept=v;assert.deepEqual(s.restore(ok('backup').backups[0]).cash,kept.cash)
})
test('receipts and refunds against a bill reverse with a linked entry',t=>{
 const s=setup(t),{ok,no}=s
 ok('sale',sale())
 let v=ok('settle',settle('FR/2026/000001',0,'Collect',{method:'Cash',amount:'50'}))
 const rc=v.settlements.at(-1).number
 no('settle',settle('FR/2026/000001',1,'Refund',{method:'Cash',amount:'40',reverses:rc}),/./);no('settle',settle('FR/2026/000001',1,'Refund',{method:'Bank',amount:'50',reverses:rc}),/./)
 v=ok('settle',settle('FR/2026/000001',1,'Refund',{method:'Cash',amount:'50',reverses:rc}))
 assert.equal(ledger(v,journal(v,today).lines,1).net,10500n);assert.equal(journal(v,today).closing,500000n)
 no('settle',settle('FR/2026/000001',2,'Refund',{method:'Cash',amount:'50',reverses:rc}),/./)
 ok('settle',settle('FR/2026/000001',2,'Collect',{method:'Cash',amount:'105'}))
 const kept=ok('status').settlements;ok('check');assert.deepEqual(s.restore(ok('backup').backups[0]).settlements,kept)
})
test('printed numbers are never issued twice after an older backup is restored',t=>{
 const s=setup(t),{ok,no}=s
 ok('sale',sale());const old=ok('backup').backups[0]
 for(let i=0;i<3;i++)ok('sale',sale())
 ok('settle',settle('FR/2026/000004',0,'Return',{quantities:['1']}))
 let v=s.restore(old);assert.equal(v.sales.length,1)
 assert.deepEqual([v.preferences.numbers.confirm,v.preferences.numbers.last.FR,v.preferences.numbers.last.CN],[true,4,1])
 no('sale',sale(),/last printed bill numbers/);no('settle',settle('FR/2026/000001',0,'Collect',{method:'Cash',amount:'5'}),/last printed/)
 no('numbers',{period:2026,last:{FR:3}},/lower/);no('numbers',{period:2025,last:{}},/financial year/)
 // The paper may show a later number than this PC remembers.
 v=ok('numbers',{period:2026,last:{FR:6}});assert.equal(v.preferences.numbers.confirm,false)
 assert.equal(ok('sale',sale()).sales[0].number,'FR/2026/000007')
 assert.match(ok('settle',settle('FR/2026/000001',0,'Return',{quantities:['1']})).settlements.at(-1).number,/^CN\/2026\/0*2$/)
 const kept=ok('status');ok('check');v=s.restore(ok('backup').backups[0]);assert.deepEqual(v.sales,kept.sales);assert.deepEqual(v.settlements,kept.settlements)
})
test('expired stock cannot be sold, even on a backdated bill',t=>{
 const s=setup(t),{ok,no}=s,old=[{lot:2,quantity:'1',rate:'105',discount:'0',gst:'5.00'}]
 no('sale',sale({lines:old}),/expired/i);no('sale',sale({date:'2026-12-01',lines:old}),/expired/i);no('sale',sale({date:'2026-12-01',lines:old,allowShortage:true}),/expired/i)
 s.day='2026-12-09';const v=ok('sale',sale({date:'2026-12-09',lines:old}))
 // A bill written while the batch was good can still be corrected later.
 s.day=today;ok('sale',{...v.sales[0].draft,revision:0,cash:'50'})
})
async function ready(s){
 const {ok}=s;ok('backupKey',{old:password,password:strong,relock:true});s.lock=strong
 const drive=path.join(s.dir,'usb');fs.mkdirSync(drive);s.drive=drive
 s.db.saveOffsite({folder:drive,sameDisk:false,set:new Date(s.day+'T09:00:00').toISOString()})
 await offsiteCopier(s.db,()=>{}).copy(true,s.db.now().getTime())
}
test('official billing starts only when every condition is met, and then enforces GST details',async t=>{
 const s=setup(t),{ok,no}=s;ok('business',{address:'1 Test Street',gstin:'36AAPFU0939F1ZW',phone:'',details:{alternate:'',fertilizer:'FL/1',wholesale:'',pesticide:'',seed:'',cotton:'',bank:'',branch:'',ifsc:''}})
 const form=(o={})=>({password,accountant:'Sample Accountant',approved:'2026-12-01',checks:ownerChecks.map(([k])=>k),...o})
 ok('sale',sale())
 assert.equal(officialProblems(ok('status'),s.db.now()).length,2);no('official',form(),/backup password/)
 await ready(s)
 assert.deepEqual(officialProblems(ok('status'),s.db.now()),[])
 no('official',form({password:'wrong'}),/./);no('official',form({checks:['format']}),/every item/);no('official',form({approved:'2027-01-01'}),/future/)
 let v=ok('official',form());assert.equal(v.preferences.official.accountant,'Sample Accountant');no('official',form(),/already started/)
 no('product',{id:2,sku:'B',name:'Item B',category:'Fertilizer',technical:'',manufacturer:'',hsn:'31',unit:'bag',barcode:'',buy:'80',sell:'105',minimum:'0',extra:{gst:'5.00'}},/./)
 no('sale',sale({lines:[{lot:3,quantity:'1',rate:'105',discount:'0',gst:'5.00'}]}),/HSN/)
 v=ok('sale',sale());assert.equal(v.sales[0].official,true);assert.equal(v.sales.at(-1).official,undefined)
 const trial=v.sales.at(-1),issued=v.sales[0],change=(x,rate)=>({...x.draft,revision:0,lines:[{...x.draft.lines[0],rate}]})
 no('sale',change(issued,'106'),/issued and cannot be changed/)
 const kept=v.sales;v=s.restore(ok('backup').backups[0]);assert.deepEqual(v.sales,kept);assert.ok(v.preferences.official)
})
test('official fertilizer bills carry the Form M details and mixed goods for a GSTIN holder are split',async t=>{
 const s=setup(t),{ok,no}=s
 const blank={alternate:'',fertilizer:'',wholesale:'',pesticide:'',seed:'',cotton:'',bank:'',branch:'',ifsc:''}
 const product=(sku,gst,o={})=>ok('product',{sku,name:'Item '+sku,category:'Fertilizer',technical:'',manufacturer:'Demo Brand',hsn:'3105',unit:'bag',barcode:'',buy:'80',sell:'105',minimum:'0',extra:{gst},...o})
 product('M','5.00');product('Z','0')
 for(const [lot,item] of [[4,3],[5,4]]){ok('lot',{product:item,number:'L'+lot,made:'',expiry:''});ok('move',{lot,period:2026,kind:'Opening',quantity:'50',reason:'Count',request:randomUUID()})}
 ok('party',{...person('GST1','Customer'),gstin:'36AAPFU0939F1ZW',address:'2 Test Street'});ok('party',{...person('NOWHERE','Customer'),village:''})
 const party=code=>ok('status').book.people.find(p=>p.code===code).id
 const line=(lot,gst='5.00')=>({lot,quantity:'1',rate:'105',discount:'0',gst}),mixed=[line(4),line(5,'0')]
 // Test copies stay as easy as before.
 ok('sale',sale({party:null,cash:'105'}));ok('sale',sale({party:party('GST1'),lines:mixed}))
 await ready(s);ok('official',{password,accountant:'AB',approved:'2026-12-01',checks:ownerChecks.map(([k])=>k)})
 const before=ok('status').sales.length
 no('sale',sale({party:null,cash:'105'}),/name and village/);no('sale',sale({party:party('NOWHERE')}),/name and village/)
 no('sale',sale(),/fertilizer licence number/);ok('business',{address:'1 Test Street',gstin:'36AAPFU0939F1ZW',phone:'',details:{...blank,fertilizer:'FL/1'}})
 no('sale',sale({series:'FW'}),/wholesale licence number/)
 no('sale',sale({party:party('GST1'),lines:mixed}),/Make two bills/)
 assert.equal(ok('status').sales.length,before,'refused bills use no number')
 ok('sale',sale({party:party('GST1'),lines:[mixed[0]]}));ok('sale',sale({party:party('GST1'),lines:[mixed[1]]}))
 let v=ok('sale',sale({lines:mixed}));assert.equal(v.sales[0].details[0].brand,'Demo Brand');assert.equal(v.sales[0].licence,'FL/1')
 v=ok('sale',sale({party:null,cash:'105',newCustomer:{name:'New Farmer',phone:'',village:'Demo'}}));assert.equal(v.sales[0].customer,'New Farmer')
 const kept=v.sales;assert.deepEqual(s.restore(ok('backup').backups[0]).sales,kept)
})
test('bank and identity numbers use a Windows key, and full identity numbers can be erased',t=>{
 const s=setup(t),{ok,no}=s,id='234567890123',bank='001122334455'
 const raw=sql=>{const d=new DatabaseSync(s.file);try{return d.prepare(sql).all()}finally{d.close()}}
 // Saved by an earlier version: sealed with the sign-in password only.
 s.db.close();{const d=new DatabaseSync(s.file);d.exec('DELETE FROM secret_key');d.close()}
 s.db=new Store(s.file);s.db.now=()=>new Date(today);s.login();s.db.recovery.storeId(1,id);s.db.recovery.saveBank(bank)
 const before=raw('SELECT sealed FROM customer_secrets')[0].sealed;s.db.close()
 s.open();s.login()
 assert.equal(raw('SELECT 1 FROM secret_key').length,1);assert.notDeepEqual(raw('SELECT sealed FROM customer_secrets')[0].sealed,before)
 assert.deepEqual([s.db.recovery.readId(1),s.db.recovery.readBank()],[id,bank])
 // Another Windows account that knows the password still cannot read them, and backups keep working.
 s.db.close();s.open('B');s.login();assert.throws(()=>s.db.recovery.readId(1));assert.match(ok('backup').profile.log[0].result,/2 unreadable saved numbers skipped/)
 s.db.close();s.open();s.login();assert.equal(s.db.recovery.readId(1),id)
 no('eraseIds',{password,confirm:'yes'},/./);no('eraseIds',{password:'wrong',confirm:'ERASE'},/./);assert.equal(s.db.recovery.readId(1),id)
 const v=ok('eraseIds',{password,confirm:'ERASE'})
 assert.equal(s.db.recovery.readId(1),'');assert.deepEqual(v.protectedIds,[])
 assert.equal(v.masters.details.find(d=>d.kind==='party'&&d.id===1).data.aadhaarTail,'0123');assert.equal(s.db.recovery.readBank(),bank)
})
test('all openings save together or not at all',t=>{
 const s=setup(t),{ok,no}=s,row=(party,amount,side='Debit',revision=1)=>({party,revision,side,amount})
 no('openings',{period:2026,reason:'Old books',rows:[row(1,'100'),row(3,'abc')]},/./);assert.equal(ok('status').book.entries.filter(e=>e.amount).length,0)
 no('openings',{period:2026,reason:'Old books',rows:[row(1,'100'),row(1,'200')]},/only once/)
 const v=ok('openings',{period:2026,reason:'Old books',rows:[row(1,'100.50'),row(2,'2500','Credit'),row(3,'75')]})
 assert.deepEqual(v.book.entries.filter(e=>e.amount).map(e=>[e.party,e.side,e.amount]),[[1,'Debit',10050],[2,'Credit',250000],[3,'Debit',7500]])
 no('openings',{period:2026,reason:'Again',rows:[row(1,'1')]},/./)
})
test('invoice settings travel in backups',t=>{
 const s=setup(t),{ok,run}=s,invoice={logo:'data:image/png;base64,iVBORw0KGgo=',id:'shop@upi',paper:'A5',telugu:true,bank:true}
 ok('preferences',{invoice});const file=ok('backup').backups[0]
 ok('preferences',{invoice:{...invoice,paper:'80'}});assert.deepEqual(s.restore(file).preferences.invoice,invoice)
 for(const bad of [{...invoice,logo:'data:image/svg+xml;base64,AA=='},{...invoice,logo:'https://example.com/x.png'},{...invoice,extra:1}])assert.ok(run('preferences',{invoice:bad}).error)
})
test('a verified copy is kept before each version change and can be put back',t=>{
 const s=setup(t),{ok}=s;ok('sale',sale())
 s.db.close()
 // Make the file look like the previous release.
 {const d=new DatabaseSync(s.file);d.exec('DROP TABLE app_settings; DROP TABLE secret_key; PRAGMA user_version=11');d.close()}
 s.open('A','0.19.0');let v=s.login();assert.equal(v.sales.length,1)
 assert.deepEqual(v.preferences.upgrades.map(u=>[u.schema,u.from]),[[11,'earlier']])
 s.db.close();s.open('A','0.19.0');v=s.login();assert.equal(v.preferences.upgrades.length,1)
 s.db.close();s.open('A','0.20.0');v=s.login();assert.deepEqual(v.preferences.upgrades.map(u=>u.from),['0.19.0','earlier'])
 ok('sale',sale());const file=v.preferences.upgrades.at(-1).file;assert.throws(()=>s.db.confirmOwner('wrong'));s.db.confirmOwner(password);s.db.close()
 assert.throws(()=>goBack(s.file,'../'+file));const {aside}=goBack(s.file,file)
 {const d=new DatabaseSync(s.file,{readOnly:true});assert.equal(d.prepare('PRAGMA user_version').get().user_version,11);assert.equal(d.prepare('SELECT count(*) n FROM sales').get().n,1);d.close()}
 {const d=new DatabaseSync(aside,{readOnly:true});assert.equal(d.prepare('SELECT count(*) n FROM sales').get().n,2);d.close()}
 // A damaged copy never replaces the working database.
 const bad=path.join(s.file+'.upgrades',file);fs.writeFileSync(bad,Buffer.concat([fs.readFileSync(bad).subarray(0,4096),Buffer.alloc(8192,7)]))
 assert.throws(()=>goBack(s.file,file));s.open('A','0.20.0');assert.equal(s.login().sales.length,1)
})
test('a database upgrade does not start without its copy',t=>{
 const s=setup(t);s.db.close()
 {const d=new DatabaseSync(s.file);d.exec('DROP TABLE app_settings; PRAGMA user_version=11');d.close()}
 fs.writeFileSync(s.file+'.upgrades','not a folder')
 assert.throws(()=>s.open('A','0.19.0'))
 {const d=new DatabaseSync(s.file,{readOnly:true});assert.equal(d.prepare('PRAGMA user_version').get().user_version,11);d.close()}
 fs.rmSync(s.file+'.upgrades');s.open('A','0.19.0');s.login()
})
test('off-PC copies are encrypted, verified, thinned and retried',async t=>{
 const s=setup(t),{ok}=s,errors=[],copier=offsiteCopier(s.db,(a,e)=>errors.push(a))
 assert.equal(await copier.copy(),false)
 const plain=ok('backup').backups[0],drive=path.join(s.dir,'usb');fs.mkdirSync(drive)
 await assert.rejects(copyOffsite(s.db.recovery.folder,plain,drive),/password/);assert.equal(fs.existsSync(offsiteFolder(drive)),false)
 fs.rmdirSync(drive);await ready(s);const now=s.db.now().getTime()
 let v=ok('status');assert.deepEqual([v.preferences.offsite.missed,copiedToday(v.preferences.offsite.last,now)],[false,true])
 const copies=fs.readdirSync(offsiteFolder(s.drive));assert.equal(copies.length,1)
 assert.deepEqual(fs.readFileSync(path.join(offsiteFolder(s.drive),copies[0])),fs.readFileSync(path.join(s.db.recovery.folder,copies[0])))
 assert.equal(await copier.copy(false,now),false)
 // The drive is unplugged for three days.
 fs.renameSync(s.drive,s.drive+'-away');s.day='2026-12-13';const later=s.db.now().getTime()
 await assert.rejects(copier.copy(false,later));assert.equal(await copier.copy(false,later+60000),false)
 v=ok('status');assert.equal(v.preferences.offsite.missed,true);assert.match(v.preferences.offsite.failed,/not connected/);assert.equal(errors.length,1)
 fs.renameSync(s.drive+'-away',s.drive);await copier.copy(true,later+700000);v=ok('status');assert.deepEqual([v.preferences.offsite.missed,v.preferences.offsite.failed],[false,undefined])
 const at=(day,h)=>new Date(day+'T'+h+':00:00').getTime()+'-hourly-'+randomUUID()+'.shopdesk'
 const a=at('2026-12-10','09'),b=at('2026-12-10','18'),c=at('2026-08-01','09'),d=at('2026-08-20','09')
 assert.deepEqual(oldCopies([a,b,c,d,'holiday.jpg'],at('2026-12-11','09').slice(0,13)*1).sort(),[a,c].sort())
})
test('background backups verify, run one at a time and report failure',async t=>{
 const s=setup(t),{ok}=s;ok('sale',sale())
 const one=s.db.recovery.saveInBackground('manual'),two=s.db.recovery.saveInBackground('manual')
 assert.equal(s.db.recovery.busy,true);assert.equal(one,two)
 // Billing continues while the copy is written.
 ok('sale',sale());const file=await one;assert.equal(ok('status').backups.length,1);assert.equal(s.db.recovery.busy,false)
 const kept=ok('status').sales.length;ok('preview',{file,password});ok('cancel');assert.equal(kept,2)
 fs.renameSync(s.db.recovery.folder,s.db.recovery.folder+'-x');fs.writeFileSync(s.db.recovery.folder,'blocked')
 await assert.rejects(s.db.recovery.saveInBackground('manual'),/Backup failed/);assert.equal(ok('status').profile.log[0].result,'Failed')
 fs.rmSync(s.db.recovery.folder);assert.equal(await s.db.recovery.dueInBackground(Date.now()),true);assert.equal(await s.db.recovery.dueInBackground(Date.now()),false)
})
test('the support file holds no customer data',t=>{
 const s=setup(t),{ok}=s;ok('sale',sale())
 const log=path.join(s.dir,'errors.log');fs.writeFileSync(log,'x Error C:\\Users\\someone\\AppData\\app.js:1\n')
 s.db.machine.encryption='on'
 const text=supportReport(s.db,log,{app:'0.19.0',electron:'45'},'1280 × 720')
 for(const secret of ['Party','CUST','Demo Shop','Test Street','36AAPFU','someone','Item A','10500','105.00'])assert.ok(!text.includes(secret),secret)
 assert.match(text,/integrity ok/);assert.match(text,/sales 1/);assert.match(text,/Disk encryption on/)
 assert.deepEqual(['1','2','3','0',''].map(readEncryption),['on','off','on','unknown','unknown'])
})

test('locked books refuse stock and GST changes that belong to the locked period',t=>{
 const s=setup(t),{ok,no}=s
 ok('purchase',{directBill:true,period:2026,party:2,kind:'Bill',ref:'B1',date:'2026-06-01',request:randomUUID(),note:'',lines:[{lot:1,source:null,quantity:'10',amount:'105'}]})
 const review={request:randomUUID(),period:2026,document:1,revision:0,gstin:'',books:{base:10000,cg:250,sg:250,ig:0},portal:null,note:'Checked'}
 const move=()=>({lot:1,period:2026,kind:'Decrease',quantity:'1',reason:'Damaged',request:randomUUID()})
 ok('books',{password,through:'2026-06-30'})
 no('tax',review,/locked/);ok('move',move())
 s.day='2027-05-01';ok('books',{password,through:'2027-03-31'})
 no('move',move(),/locked/);no('move',{kind:'Count',period:2026,reason:'Late',rows:[{lot:1,expected:59000,actual:'50',request:randomUUID()}]},/locked/)
 ok('books',{password,through:''});ok('tax',review);ok('move',move())
})
test('a year that began after the restored backup also waits for its last numbers',t=>{
 const s=setup(t),{ok,no}=s
 ok('backup');const file=s.db.recovery.list()[0],real=Date
 // The backup is from 2026-27 and is restored in May 2027.
 global.Date=class extends real{constructor(...a){super(...(a.length?a:['2027-05-02T10:00:00']))}static now(){return new real('2027-05-02T10:00:00').getTime()}}
 try{s.day='2027-05-02';s.restore(file)}finally{global.Date=real}
 const v=ok('year',{start:2027});assert.equal(v.preferences.numbers.confirm,true)
 const next=()=>sale({period:2027,date:'2027-05-02',allowShortage:true})
 no('sale',next(),/last printed/)
 ok('numbers',{period:2027,last:{FR:41}});assert.equal(ok('sale',next()).sales[0].seq,42)
})
test('going back to an earlier database never repeats printed numbers',t=>{
 const s=setup(t),{ok,no}=s
 ok('sale',sale());s.db.close();s.open('A','0.19.0');s.login();const file=ok('status').preferences.upgrades[0].file
 ok('sale',sale());ok('sale',sale());s.db.close()
 const r=goBack(s.file,file);assert.equal(r.kept,true);assert.match(r.shown.join(),/FR\/.*3/)
 s.open('A','0.19.0');const v=s.login();assert.equal(v.sales.length,1);assert.equal(v.preferences.numbers.confirm,true)
 no('sale',sale(),/last printed/);no('numbers',{period:2026,last:{FR:2}},/lower/)
 ok('numbers',{period:2026,last:{}});assert.deepEqual(ok('sale',sale()).sales.map(x=>x.seq).sort(),[1,4])
})
test('returning to a version without number limits shows them and asks again after the next upgrade',t=>{
 const s=setup(t),{ok}=s
 ok('sale',sale());s.db.db.exec('DROP TABLE app_settings; DROP TABLE secret_key; PRAGMA user_version=11');s.db.close()
 s.open('A','0.19.0');s.login();const file=ok('status').preferences.upgrades[0].file;assert.equal(ok('status').preferences.numbers.confirm,false)
 ok('sale',sale());s.db.close();const r=goBack(s.file,file);assert.equal(r.kept,false);assert.match(r.shown.join(),/FR\/.*2/)
 s.open('A','0.19.0');assert.equal(s.login().preferences.numbers.confirm,true)
})
test('a mistyped last number cannot skip a series by accident',t=>{
 const {ok,no}=setup(t)
 no('numbers',{period:2026,last:{FR:99999}},/skip/);ok('numbers',{period:2026,last:{FR:1000}})
 ok('numbers',{period:2026,last:{FR:5000},sure:true});assert.equal(ok('sale',sale()).sales[0].seq,5001)
})
test('official billing does not accept an off-PC copy on the same disk',()=>{
 const view=sameDisk=>({profile:{gstin:'36AAPFU0939F1ZV',address:'x'},backupLock:{state:'ready'},preferences:{offsite:{folder:'D:/x',sameDisk,last:new Date().toISOString()}}})
 assert.match(officialProblems(view(true)).join(),/same disk/);assert.ok(!officialProblems(view(false)).join().includes('disk'));assert.ok(!officialProblems(view(null)).join().includes('disk'))
})
test('updating moves the old A4 default to half pages, keeps other sizes and keeps a copy',t=>{
 for(const [before,after] of [['A4','Half'],['A5','A5'],['80','80']]){
  const s=setup(t);s.ok('preferences',{invoice:{logo:'',id:'',paper:before,telugu:false,bank:false}});s.db.close()
  {const d=new DatabaseSync(s.file);d.exec('PRAGMA user_version=12');d.close()}
  s.open('A','0.20.0');const v=s.login();assert.equal(v.preferences.invoice.paper,after);assert.equal(v.preferences.upgrades[0].schema,12)
 }
})
