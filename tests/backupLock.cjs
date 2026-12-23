const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {Store}=require('../build/desktop/store')
const {isLocked}=require('../build/desktop/backupLock')
const {backupPasswordProblem,suggestBackupPassword}=require('../build/shared/backupPassword')
const pin='4826',strong='tractor-monsoon-violet-73',owner={name:'owner',password:pin,shop:'Demo Shop'}
const vault=tag=>({isEncryptionAvailable:()=>true,encryptString:s=>Buffer.from(tag+s),decryptString:b=>{
 const s=Buffer.from(b).toString();if(s[0]!==tag)throw Error('Other Windows profile');return s.slice(1)
}})
function fixture(t,setup=true){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'shopdesk-lock-')),file=path.join(dir,'w.sqlite'),stores=[]
 const start=(tag='A')=>{const db=new Store(file,vault(tag));stores.push(db);return db}
 t.after(()=>{for(const s of stores)try{s.close()}catch{};fs.rmSync(dir,{recursive:true,force:true})})
 const db=start();if(setup){ok(db,'setup',owner);ok(db,'year',{start:2026})}
 return {dir,file,db,start,at:name=>path.join(file+'.backups',name)}
}
const ok=(db,...a)=>{const r=db.dispatch(...a);assert.equal(r.error,undefined);return r.view}
const set=(password=strong,relock=true)=>({old:pin,password,relock})

test('weak backup passwords are refused and suggestions are strong',()=>{
 for(const bad of ['short','123456789012','98480 22338 11','password1234','aaaaaaaaaaaaaaaa','Demo Shop 2026',' tractor-monsoon','qwertyuiop123','abababababab'])assert.ok(backupPasswordProblem(bad,['owner','Demo Shop']),bad)
 assert.equal(backupPasswordProblem(strong,['owner','Demo Shop']),'')
 const made=new Set(Array.from({length:200},suggestBackupPassword))
 assert.equal(made.size,200)
 for(const x of made){assert.match(x,/^([a-z2-9]{4}-){4}[a-z2-9]{4}$/);assert.equal(backupPasswordProblem(x,['owner']),'')}
})
test('a backup password locks new and existing copies and the short sign-in password no longer opens them',t=>{
 const {db,at,start}=fixture(t)
 const before=ok(db,'backup').backups[0]
 assert.deepEqual(ok(db,'status').backupLock,{state:'none',weak:[before]})
 ok(db,'preview',{file:before,password:pin});ok(db,'cancel')
 assert.ok(db.dispatch('backupKey',{...set(),old:'9999'}).error)
 assert.match(db.dispatch('backupKey',set('123456789012')).error,/Numbers alone/)
 assert.equal(ok(db,'status').backupLock.state,'none')
 const v=ok(db,'backupKey',set())
 assert.deepEqual(v.relocked,{done:1,left:0});assert.deepEqual(v.backupLock,{state:'ready',weak:[]});assert.equal(v.backups.length,2)
 for(const file of v.backups){
  assert.ok(isLocked(fs.readFileSync(at(file))))
  assert.match(db.dispatch('preview',{file,password:pin}).error,/needs its backup password/)
  assert.equal(ok(db,'preview',{file,password:strong}).preview.shop,'Demo Shop');ok(db,'cancel')
 }
 // Hourly copies need no prompt, also after a restart.
 db.close();const next=start();ok(next,'login',{name:'owner',password:pin});next.recovery.due()
 const hourly=next.recovery.list().find(f=>f.includes('hourly'));ok(next,'preview',{file:hourly,password:strong})
 ok(next,'restore',{confirm:'RESTORE',password:pin})
 const safety=next.recovery.list().find(f=>f.includes('safety'));ok(next,'preview',{file:safety,password:strong})
 // The sign-in password can change without affecting backups.
 ok(next,'password',{old:pin,password:'7351'});ok(next,'backup');ok(next,'preview',{file:next.recovery.list()[0],password:strong})
 assert.ok(!fs.readdirSync(path.dirname(at('x'))).some(f=>f.endsWith('.partial')))
})
test('copies can be left alone, and older sign-in passwords stay usable',t=>{
 const {db}=fixture(t)
 const first=ok(db,'backup').backups[0]
 ok(db,'password',{old:pin,password:'7351'})
 let v=ok(db,'backupKey',{old:'7351',password:strong,relock:false})
 assert.deepEqual(v.relocked,{done:0,left:0});assert.deepEqual(v.backupLock.weak,[first])
 v=ok(db,'backupKey',{old:'7351',password:strong+'x',relock:true})
 assert.deepEqual(v.relocked,{done:1,left:1});assert.deepEqual(v.backupLock.weak,[first])
 ok(db,'preview',{file:first,password:pin})
 for(const file of v.backups.filter(f=>f!==first)){assert.ok(db.dispatch('preview',{file,password:strong}).error);ok(db,'preview',{file,password:strong+'x'})}
})
test('a damaged header, salt or body is rejected and a damaged old copy is left as it was',t=>{
 const {db,at}=fixture(t)
 const old=ok(db,'backup').backups[0],bytes=fs.readFileSync(at(old));bytes[90]^=1;fs.writeFileSync(at(old),bytes)
 const v=ok(db,'backupKey',set());assert.deepEqual(v.relocked,{done:0,left:1});assert.deepEqual(fs.readFileSync(at(old)),bytes)
 const file=v.backups[0],good=fs.readFileSync(at(file))
 for(const i of [1,10,45,60,75,good.length-1]){
  const bad=Buffer.from(good);bad[i]^=1;fs.writeFileSync(at(file),bad)
  assert.ok(db.dispatch('preview',{file,password:strong}).error,'byte '+i)
 }
 fs.writeFileSync(at(file),good);ok(db,'preview',{file,password:strong})
})
test('a lost Windows key pauses backups clearly and setting the password again repairs it',t=>{
 const {db,start}=fixture(t)
 ok(db,'backupKey',set());db.close()
 const moved=start('B');ok(moved,'login',{name:'owner',password:pin})
 assert.equal(ok(moved,'status').backupLock.state,'broken')
 const count=moved.recovery.list().length
 assert.match(moved.dispatch('backup').error,/set the backup password again/);assert.equal(moved.recovery.list().length,count)
 const v=ok(moved,'backupKey',set('orchard-lantern-pickle-58'));assert.equal(v.backupLock.state,'ready');assert.equal(v.relocked.left,1)
 ok(moved,'backup')
})
test('recovery on another PC keeps the backup password and accepts a new sign-in password',t=>{
 const a=fixture(t),b=fixture(t,false)
 const v=ok(a.db,'backupKey',set()),file=a.at(v.backups[0])
 assert.ok(b.db.dispatch('external',{password:pin},file).error)
 ok(b.db,'external',{password:strong},file)
 const done=ok(b.db,'restore',{confirm:'RESTORE',password:'1590'})
 assert.equal(done.shop,'Demo Shop');assert.equal(done.backupLock.state,'ready')
 const made=ok(b.db,'backup').backups[0];ok(b.db,'preview',{file:made,password:strong})
})
test('a failed first copy keeps the previous protection',t=>{
 const {db}=fixture(t),save=db.recovery.save.bind(db.recovery)
 db.recovery.save=()=>{throw Error('disk')}
 assert.ok(db.dispatch('backupKey',set()).error)
 db.recovery.save=save
 const r=db.dispatch('status');if(!r.view.me)ok(db,'login',{name:'owner',password:pin})
 assert.equal(ok(db,'status').backupLock.state,'none')
})
test('the version shown on screen matches the package',()=>{
 const {version}=require('../package.json')
 for(const file of ['src/index.html','src/portal.tsx'])assert.ok(fs.readFileSync(path.join(__dirname,'..',file),'utf8').includes('ShopDesk '+version),file)
})
