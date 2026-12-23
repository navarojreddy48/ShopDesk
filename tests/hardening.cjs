const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{randomUUID}=require('node:crypto')
const {DatabaseSync}=require('node:sqlite')
const {Store}=require('../build/desktop/store')
const {expiredCopies}=require('../build/desktop/recovery')
const {errorLog}=require('../build/desktop/diagnostics')
const {futureDate}=require('../build/shared/entryChecks')
const password='sample-owner-password'
const vault=tag=>({isEncryptionAvailable:()=>true,encryptString:s=>Buffer.from(tag+s),decryptString:b=>{
 const s=Buffer.from(b).toString();if(s[0]!==tag)throw Error('Other Windows profile');return s.slice(1)
}})
function open(t,tag='A',report){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'shopdesk-hard-')),file=path.join(dir,'w.sqlite')
 const stores=[]
 const start=(key=tag)=>{const db=new Store(file,vault(key),report);stores.push(db);return db}
 t.after(()=>{for(const s of stores)try{s.close()}catch{};fs.rmSync(dir,{recursive:true,force:true})})
 return {dir,file,start}
}
const ok=(db,...a)=>{const r=db.dispatch(...a);assert.equal(r.error,undefined);return r.view}
function seed(db){
 ok(db,'setup',{name:'owner',password,shop:'Demo Shop'});ok(db,'year',{start:2026})
 ok(db,'business',{address:'1 Test Street',gstin:'36AAPFU0939F1ZV',phone:''})
 ok(db,'product',{sku:'UREA',name:'Urea',category:'Fertilizer',technical:'',manufacturer:'',hsn:'3102',unit:'bag',barcode:'',buy:'100',sell:'120',minimum:'0',extra:{gst:'5.00'}})
 ok(db,'lot',{product:1,number:'B1',made:'',expiry:''})
 ok(db,'move',{lot:1,period:2026,kind:'Opening',quantity:'100',reason:'Count',request:randomUUID()})
}
const sale=()=>({period:2026,date:'2026-12-01',series:'FR',party:null,tax:'Local',inclusive:true,place:'36 Telangana',round:true,discount:'0',cash:'120',upi:'0',card:'0',request:randomUUID(),lines:[{lot:1,quantity:'1',rate:'120',discount:'0',gst:'5.00'}]})
const draft=(db,values={a:1})=>{const request=randomUUID();db.entryDraft('2026/sale/pos',request,JSON.stringify({request,time:'today',values}));return request}

test('unreadable drafts from another Windows profile never block backup, check or restore',t=>{
 const {start}=open(t),a=start('A');seed(a);ok(a,'sale',sale());draft(a);a.close()
 const b=start('B');ok(b,'login',{name:'owner',password})
 draft(b,{kept:true})
 let v=ok(b,'backup')
 assert.equal(v.profile.log[0].result,'Verified · 1 unreadable drafts skipped')
 ok(b,'check')
 const p=ok(b,'preview',{file:v.backups[0],password}).preview
 assert.equal(p.drafts,1);assert.equal(p.sales,1)
 v=ok(b,'restore',{confirm:'RESTORE',password})
 assert.equal(v.sales.length,1)
 assert.equal(JSON.parse(b.entryDraft('2026/sale/pos','list'))[0].values.kept,true)
})

test('compressed snapshots shrink and snapshots written before compression still restore',t=>{
 const {file,start}=open(t),db=start();seed(db);ok(db,'sale',sale())
 const name=ok(db,'backup').backups[0],bytes=fs.readFileSync(path.join(file+'.backups',name))
 const crypto=require('node:crypto'),zlib=require('node:zlib')
 const id=bytes.subarray(0,36),key=crypto.scryptSync(password,'ShopDesk-v3:'+id,32,{N:32768,r:8,p:2,maxmem:64*1024*1024})
 const d=crypto.createDecipheriv('aes-256-gcm',key,bytes.subarray(36,48));d.setAAD(id);d.setAuthTag(bytes.subarray(48,64))
 const json=zlib.gunzipSync(Buffer.concat([d.update(bytes.subarray(64)),d.final()]))
 assert.ok(bytes.length*2<json.length)
 const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key,iv);c.setAAD(id)
 const body=Buffer.concat([c.update(json),c.final()]),old=Date.now()+'-manual-'+randomUUID()+'.shopdesk'
 fs.writeFileSync(path.join(file+'.backups',old),Buffer.concat([id,iv,c.getAuthTag(),body]))
 ok(db,'sale',sale())
 ok(db,'preview',{file:old,password})
 assert.equal(ok(db,'restore',{confirm:'RESTORE',password}).sales.length,1)
})

test('hourly retention thins old hourly copies only',()=>{
 const now=new Date(2026,11,20,18).getTime(),hour=3600000
 const name=(at,kind)=>at+'-'+kind+'-'+randomUUID()+'.shopdesk'
 const at=(m,d,h)=>new Date(2026,m,d,h).getTime()
 const recent=[1,5,30,47].map(h=>name(now-h*hour,'hourly'))
 const day=[9,12,17].map(h=>name(at(11,10,h),'hourly'))
 const month=[2,14,28].map(d=>name(at(5,d,12),'hourly'))
 const other=[9,12].flatMap(h=>[name(at(5,2,h),'manual'),name(at(5,2,h),'safety')])
 const gone=expiredCopies([...recent,...day,...month,...other,'notes.txt'],now)
 assert.deepEqual(new Set(gone),new Set([day[0],day[1],month[0],month[1]]))
})

test('an hourly backup clears partial files left by an interrupted copy',t=>{
 const {file,start}=open(t),db=start();seed(db)
 const now=Date.now();db.recovery.due(now);assert.equal(db.recovery.list().length,1)
 const partial=path.join(file+'.backups',now+'-hourly-'+randomUUID()+'.shopdesk.partial');fs.writeFileSync(partial,'x')
 db.recovery.due(now+3600001);assert.equal(db.recovery.list().length,2);assert.equal(fs.existsSync(partial),false)
})

test('repeated wrong passwords are recorded and slowed while the correct one works at once',t=>{
 const {file,start}=open(t);let db=start();seed(db)
 for(let i=0;i<5;i++)assert.match(db.dispatch('access',{old:'bad',mode:'require'}).error,/Check your username/)
 assert.equal(ok(db,'status').events.filter(e=>e.action==='Authentication failed').length,5)
 db.close();db=start()
 let at=performance.now();assert.ok(db.dispatch('login',{name:'owner',password:'bad'}).error);assert.ok(performance.now()-at>=990)
 at=performance.now();ok(db,'login',{name:'owner',password});assert.ok(performance.now()-at<900)
})

test('a busy database reports the cause, saves nothing and keeps the owner signed in',t=>{
 const seen=[],{file,start}=open(t,'A',(action,e)=>seen.push([action,e.errcode])),db=start();seed(db)
 const other=new DatabaseSync(file);other.exec('BEGIN IMMEDIATE')
 const r=db.dispatch('sale',sale())
 other.exec('ROLLBACK');other.close()
 assert.match(r.error,/Another program/);assert.ok(r.view.me);assert.equal(r.view.sales.length,0)
 assert.deepEqual(seen,[['sale',5]]);ok(db,'sale',sale())
})

test('batch movement lookups use an index as history grows',t=>{
 const {file,start}=open(t);seed(start())
 const raw=new DatabaseSync(file)
 const plan=raw.prepare("EXPLAIN QUERY PLAN SELECT 1 FROM lots b JOIN moves m ON m.lot=b.id JOIN sale_moves k ON k.movement=m.id WHERE b.product=? AND m.period>=?").all().map(x=>x.detail).join()
 raw.close();assert.match(plan,/moves_by_lot/)
})

test('error log keeps the operation and stack without rejected values',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'shopdesk-log-')),file=path.join(dir,'errors.log')
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 try{JSON.parse('secret-value')}catch(e){errorLog(file)('party',e)}
 const text=fs.readFileSync(file,'utf8')
 assert.match(text,/party \| SyntaxError/);assert.equal(text.includes('secret-value'),false)
 errorLog(path.join(dir,'missing','x.log'))('sale',Error('ignored'))
})

test('future dates are detected on the local calendar',()=>{
 const now=new Date(2026,11,23,23,59)
 assert.equal(futureDate('2026-12-23',now),false);assert.equal(futureDate('2026-12-24',now),true);assert.equal(futureDate('',now),false)
})
