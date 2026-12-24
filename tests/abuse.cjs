// Hostile input, repeated submissions and a crash in the middle of saving. Made-up data only.
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{randomUUID}=require('node:crypto'),{spawn}=require('node:child_process')
const {DatabaseSync}=require('node:sqlite')
const {Store}=require('../build/desktop/store')
const password='sample-owner-password'
const vault={isEncryptionAvailable:()=>true,encryptString:s=>Buffer.from('A'+s),decryptString:b=>Buffer.from(b).toString().slice(1)}
const ok=(db,...a)=>{const r=db.dispatch(...a);assert.equal(r.error,undefined);return r.view}
const sale=()=>({period:2026,date:'2026-12-01',series:'FR',party:null,tax:'Local',inclusive:true,place:'36 Telangana',round:true,discount:'0',cash:'120',upi:'0',card:'0',request:randomUUID(),lines:[{lot:1,quantity:'1',rate:'120',discount:'0',gst:'5.00'}]})
const stores=[]
function folder(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'shopdesk-abuse-'));t.after(()=>{for(const db of stores.splice(0))try{db.close()}catch{};fs.rmSync(dir,{recursive:true,force:true,maxRetries:5})});return path.join(dir,'w.sqlite')}
function seeded(file){
 const db=new Store(file,vault)
 ok(db,'setup',{name:'owner',password,shop:'Demo Shop'});ok(db,'year',{start:2026});ok(db,'business',{address:'1 Test Street',gstin:'36AAPFU0939F1ZV',phone:''})
 ok(db,'product',{sku:'UREA',name:'Urea',category:'Fertilizer',technical:'',manufacturer:'',hsn:'3102',unit:'bag',barcode:'',buy:'100',sell:'120',minimum:'0',extra:{gst:'5.00'}})
 ok(db,'lot',{product:1,number:'B1',made:'',expiry:''});ok(db,'move',{lot:1,period:2026,kind:'Opening',quantity:'5000',reason:'Count',request:randomUUID()});ok(db,'sale',sale())
 return db
}
const ledger=file=>{const d=new DatabaseSync(file,{readOnly:true});try{return JSON.stringify(['sales','sale_events','moves','products','parties','lots','cash_entries','purchase_docs'].filter(t=>d.prepare('SELECT 1 FROM sqlite_master WHERE name=?').get(t)).map(t=>[t,d.prepare('SELECT * FROM '+t).all()]))}finally{d.close()}}
const writes=['business','year','party','opening','product','lot','move','purchase','sale','settle','cash','tax','master','preferences','books','numbers','official','eraseIds','openings','restore','preview','password','access']

test('hostile input to every command changes no records and reveals no internals',t=>{
 const file=folder(t),db=seeded(file);stores.push(db)
 const before=ledger(file),bad=[undefined,null,0,'',[],{},'x',{__proto__:{admin:true}},{period:2026,request:"'; DROP TABLE sales;--"},{name:"' OR 1=1 --",code:"'",sku:"\u0000"},{id:-1,party:1e99,lot:'1 OR 1=1'},{...sale(),lines:[{lot:1,quantity:'-5',rate:'120',discount:'0',gst:'5.00'}]},{...sale(),lines:[{lot:1,quantity:'NaN',rate:'Infinity',discount:'0',gst:'5.00'}]},{...sale(),cash:'-120'},{...sale(),extra:'field'},{...sale(),period:1999},{...sale(),date:'2026-02-31'},{...sale(),lines:[]},{...sale(),lines:Array(5000).fill({lot:1,quantity:'1',rate:'1',discount:'0',gst:'0'})}]
 for(const cmd of [...writes,'nonsense','constructor','__proto__'])for(const input of bad){
  if(cmd==='eraseIds'&&input===undefined)continue
  const r=db.dispatch(cmd,input)
  if(r.error)assert.doesNotMatch(r.error,/SQLITE|sqlite|SELECT|INSERT|\.ts:|\.js:|at Object|constraint/,cmd+': '+r.error)
 }
 assert.equal(ledger(file),before)
 ok(db,'check')
})
test('nothing can be changed or read before signing in',t=>{
 const file=folder(t);seeded(file).close();const before=ledger(file),db=new Store(file,vault);stores.push(db)
 for(const cmd of [...writes,'backup','check']){const r=db.dispatch(cmd,cmd==='sale'?sale():{});assert.ok(r.error||!r.view.me,cmd);assert.equal(r.view.sales,undefined,cmd);assert.equal(r.view.book,undefined,cmd)}
 assert.equal(ledger(file),before)
})
test('the same request sent again is saved once',t=>{
 const file=folder(t),db=seeded(file);stores.push(db)
 const s=sale();for(let i=0;i<5;i++)ok(db,'sale',s)
 assert.equal(ok(db,'status').sales.length,2)
 const changed=db.dispatch('sale',{...s,cash:'119'});assert.ok(changed.error);assert.equal(changed.view.sales.length,2)
 const v={request:randomUUID(),period:2026,kind:'Expense',date:'2026-12-01',account:'Cash',amount:500,note:'Tea',payment:null};for(let i=0;i<3;i++)ok(db,'cash',v)
 assert.equal(ok(db,'status').cash.length,1)
})
test('a crash while saving leaves only whole bills and the database opens again',async t=>{
 const file=folder(t);seeded(file).close()
 const code=`const {Store}=require(${JSON.stringify(path.resolve(__dirname,'../build/desktop/store'))}),{randomUUID}=require('crypto')
 const db=new Store(${JSON.stringify(file)},{isEncryptionAvailable:()=>true,encryptString:s=>Buffer.from('A'+s),decryptString:b=>Buffer.from(b).toString().slice(1)})
 db.dispatch('login',{name:'owner',password:${JSON.stringify(password)}});const s=${JSON.stringify(sale())};process.send('go')
 for(;;)db.dispatch('sale',{...s,request:randomUUID()})`
 for(const wait of [120,260,410]){
  const child=spawn(process.execPath,['--no-warnings','-e',code],{stdio:['ignore','ignore','ignore','ipc']})
  await new Promise((r,j)=>{child.once('message',r);child.once('exit',()=>j(Error('Child stopped early')))})
  await new Promise(r=>setTimeout(r,wait));const gone=new Promise(r=>child.once('exit',r));child.kill('SIGKILL');await gone
  const db=new Store(file,vault);const v=ok(db,'login',{name:'owner',password})
  assert.ok(v.sales.length>1);assert.deepEqual(v.sales.map(s=>s.seq).sort((a,b)=>a-b),v.sales.map((_,i)=>i+1))
  ok(db,'check');db.close()
 }
})
test('a full disk saves nothing, explains itself and recovers when space returns',t=>{
 const file=folder(t),db=seeded(file);stores.push(db)
 const pages=db.db.prepare('PRAGMA page_count').get().page_count;db.db.exec('PRAGMA max_page_count='+pages)
 let r,saved=1;for(let i=0;i<200;i++){r=db.dispatch('sale',sale());if(r.error)break;saved++}
 assert.ok(r.error,'The disk limit was never reached');assert.match(r.error,/disk|space|full/i)
 assert.equal(r.view.me.name,'owner');assert.equal(r.view.sales.length,saved)
 db.db.exec('PRAGMA max_page_count=1000000')
 assert.equal(ok(db,'sale',sale()).sales.length,saved+1);ok(db,'check')
})
