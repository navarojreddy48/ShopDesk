const test=require('node:test'),assert=require('node:assert/strict')
const {Store}=require('../build/desktop/store')
const {DatabaseSync}=require('node:sqlite')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const password='fixture-pass-123',owner={name:'owner',password}
function start(t){
 const db=new Store(':memory:')
 t.after(()=>db.close())
 const run=(...args)=>db.dispatch(...args)
 assert.equal(run('setup',{...owner,shop:'Demo'}).view.me.name,'owner')
 return run
}
test('one owner, no staff commands or lock settings',t=>{
 const run=start(t)
 for(const cmd of ['create','toggle','setup','activity'])assert.ok(run(cmd,owner).error)
 assert.ok(run('settings',{shop:'New',minutes:1}).error)
 assert.deepEqual(Object.keys(run('status').view).sort(),['automatic','backups','book','cash','copies','events','first','inventory','masters','me','priorClosing','profile','protectedIds','purchases','sales','settlements','shop','tax'])
})
test('session survives inactivity until sign out',t=>{
 const run=start(t)
 t.mock.method(Date,'now',()=>9999999999999)
 assert.equal(run('status').view.me.name,'owner')
 assert.equal(run('logout').view.me,undefined)
 assert.ok(run('settings',{shop:'Other'}).error)
})
test('correct password works immediately after repeated failures',t=>{
 const run=start(t)
 run('logout')
 for(let i=0;i<6;i++)assert.ok(run('login',{...owner,password:'wrong'}).error)
 assert.ok(run('login',owner).view.me)
 assert.ok(!run('password',{old:password,password:password+'2'}).error)
 run('logout');assert.ok(run('login',owner).error)
 assert.ok(run('login',{...owner,password:password+'2'}).view.me)
})
test('v1 migration retains shop, first active administrator and history',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'desk-migration-'))
 const file=path.join(dir,'old.sqlite')
 const old=new DatabaseSync(file)
 old.exec("CREATE TABLE settings(shop,minutes);INSERT INTO settings VALUES('Demo',1);CREATE TABLE users(name,role,enabled,digest);CREATE TABLE audit(id INTEGER PRIMARY KEY,time TEXT DEFAULT CURRENT_TIMESTAMP,actor,action);INSERT INTO audit(actor,action) VALUES('owner','Original');CREATE TABLE throttle(id);PRAGMA user_version=1")
 const digest=require('@node-rs/argon2').hashSync(password)
 for(const [n,r] of [['clerk','Cashier'],['owner','Administrator'],['other','Administrator']])old.prepare('INSERT INTO users VALUES(?,?,1,?)').run(n,r,digest)
 old.close()
 const db=new Store(file)
 t.after(()=>{db.close();fs.rmSync(dir,{recursive:true,force:true})})
 for(const name of ['clerk','other'])assert.ok(db.dispatch('login',{name,password}).error)
 const v=db.dispatch('login',owner).view
 assert.equal(v.shop,'Demo');assert.ok(v.events.some(e=>e.action==='Original'))
})

test('password prompt defaults on and four characters are sufficient',t=>{
 const run=start(t)
 assert.equal(run('status').view.automatic,false)
 assert.ok(run('password',{old:password,password:'123'}).error)
 assert.ok(!run('password',{old:password,password:'1234'}).error)
 run('logout')
 assert.ok(run('access',{old:'1234',mode:'skip'}).error)
 assert.ok(run('login',{name:'owner',password:'1234'}).view.me)
})
