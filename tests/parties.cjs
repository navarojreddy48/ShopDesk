const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto')
const {DatabaseSync}=require('node:sqlite'),{Store}=require('../build/desktop/store')
const password='owner-demo-only-123'
const person={code:'c01',name:'Sample farmer',kind:'FarmerSupplier',phone:'1234567890',village:'Example',mandal:'District',address:'',gstin:'',credit:'100.09'}
const entry={party:1,period:2025,revision:1,side:'Debit',amount:'110.11',reason:'Verified opening'}
function start(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'desk-contact-')),file=path.join(dir,'db.sqlite')
 const db=new Store(file)
 t.after(()=>{db.close();fs.rmSync(dir,{recursive:true,force:true})})
 const ok=(...args)=>{const r=db.dispatch(...args);assert.ok(!r.error,r.error);return r.view}
 const deny=(...args)=>assert.ok(db.dispatch(...args).error)
 ok('setup',{name:'owner',shop:'Test shop',password});ok('party',person)
 return {ok,deny,db,file,dir}
}
test('shared phones, immutable account codes, optional and zero limits',t=>{
 const {ok,deny}=start(t)
 deny('party',{...person,code:'C01'});deny('party',{...person,id:1,code:'C99'})
 for(const credit of ['1.123','-4','1e3'])deny('party',{...person,id:1,credit})
 deny('party',{...person,id:1,phone:'not valid'})
 ok('party',{...person,name:'Shop B',kind:'Supplier',code:'s01',credit:''})
 const v=ok('party',{...person,name:'Shop C',code:'s02',credit:'0'})
 assert.deepEqual(v.book.people.map(p=>p.credit),[10009,null,0])
 assert.equal(ok('party',{...person,id:1,name:'Changed'}).book.people.find(p=>p.id===1).name,'Changed')
 ok('logout');deny('party',person);deny('opening',entry);assert.ok(!ok('status').book)
})
test('openings are year-scoped, revision controlled and exact to paise',t=>{
 const {ok,deny}=start(t)
 deny('opening',entry);ok('year',{start:2025})
 for(const bad of [{party:9},{amount:'100.004'},{amount:'-1'},{reason:'  '},{side:'Unknown'},{revision:2}])deny('opening',{...entry,...bad})
 ok('opening',entry);deny('opening',entry)
 const v=ok('opening',{...entry,revision:2,side:'Credit',amount:'5.01',reason:'Correction'})
 assert.deepEqual(v.book.entries.map(e=>e.amount),[11011,501])
 assert.equal(ok('year',{start:2026}).book.entries.length,0)
 deny('opening',entry);ok('opening',{...entry,period:2026,amount:'0'})
 assert.equal(ok('year',{start:2025}).book.entries[1].side,'Credit')
})
test('snapshot restores both years, profile and corrections with safety rollback',t=>{
 const {ok}=start(t)
 ok('year',{start:2025});ok('opening',entry)
 ok('opening',{...entry,revision:2,amount:'50'})
 ok('year',{start:2026});ok('opening',{...entry,period:2026,amount:'3.33'})
 const file=ok('backup').backups[0]
 ok('party',{...person,id:1,name:'After backup'})
 const preview=ok('preview',{file,password}).preview
 assert.equal(preview.contacts,1);assert.equal(preview.openings,3)
 const v=ok('restore',{confirm:'RESTORE',password})
 assert.equal(v.book.people[0].name,person.name);assert.equal(v.book.entries[0].amount,333)
 assert.equal(ok('year',{start:2025}).book.entries.length,2)
 ok('preview',{file:v.backups.find(f=>f.includes('safety')),password})
 assert.equal(ok('restore',{confirm:'RESTORE',password}).book.people[0].name,'After backup')
})
test('format 4 snapshot cannot remove contact profiles',t=>{
 const {db,file,dir}=start(t)
 const other=new DatabaseSync(file)
 const identity=other.prepare('SELECT identity FROM profile').get().identity;other.close()
 const snap={schema:4,identity,shop:'Demo',owner:'owner',created:new Date().toISOString(),business:{address:'',gstin:'',phone:''},years:[],active:null,staging:[],events:[],inventory:{products:[],lots:[],moves:[]}}
 const k=crypto.scryptSync(password,'ShopDesk-v3:'+identity,32,{N:32768,r:8,p:2,maxmem:64*1024*1024}),iv=crypto.randomBytes(12)
 const cipher=crypto.createCipheriv('aes-256-gcm',k,iv);cipher.setAAD(Buffer.from(identity))
 const data=Buffer.concat([cipher.update(JSON.stringify(snap)),cipher.final()])
 const fileName=path.join(dir,'old.shopdesk')
 fs.writeFileSync(fileName,Buffer.concat([Buffer.from(identity),iv,cipher.getAuthTag(),data]))
 assert.match(db.dispatch('external',{password},fileName).error,/lacks contacts/)
 assert.equal(db.dispatch('status').view.book.people.length,1)
})
