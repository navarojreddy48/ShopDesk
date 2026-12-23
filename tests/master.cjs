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
const record={kind:'Place',code:'pl1',name:'Town',active:true,hsn:'',edit:false}
const item={name:'Seed',sku:'A',barcode:'',technical:'',manufacturer:'',hsn:'',category:'Seed',unit:'kg',buy:'10',sell:'15',minimum:'1'}
test('codes, archived links, repeated edits and year-independent master details',t=>{
 const {ok,deny}=start(t)
 ok('master',record);deny('master',{...record,code:'PL1'})
 ok('master',{...record,kind:'Broker'})
 ok('party',{...person,id:1,extra:{Place:'PL1',Broker:'PL1',grace:'30'}})
 ok('master',{...record,edit:true,active:false})
 deny('party',{...person,code:'C02',extra:{Place:'PL1'}})
 ok('party',{...person,id:1,extra:{Place:'PL1',Broker:'PL1',grace:'20'}})
 const v=ok('year',{start:2026})
 assert.equal(v.masters.details[0].data.grace,'20')
 assert.equal(v.book.people.length,1)
 ok('logout');deny('master',record)
})
test('invalid links and values roll back inserted and edited records',t=>{
 const {ok,deny}=start(t)
 for(const extra of [{Technical:'bad'},{gst:'101'},{wholesale:'0'},{conversion:'-1'}])deny('product',{...item,extra})
 for(const extra of [{aadhaarTail:'123456789012'},{bankTail:'1234567'},{Broker:'missing'}])deny('party',{...person,id:1,name:'Wrong',extra})
 const v=ok('status')
 assert.equal(v.book.people[0].name,person.name);assert.equal(v.inventory.products.length,0)
})
test('recovery restores linked item and party data',t=>{
 const {ok,deny}=start(t)

 ok('master',{...record,kind:'Technical',hsn:'1234'})
 ok('product',{...item,extra:{Technical:'PL1',gst:'5',wholesale:'12.25'}})
 ok('party',{...person,id:1,extra:{bankTail:'0123'}})

 const file=ok('backup').backups[0]
 assert.equal(ok('preview',{file,password}).preview.masters,3)
 const v=ok('restore',{password,confirm:'RESTORE'})
 assert.equal(v.masters.records[0].hsn,'1234')
 assert.equal(v.masters.details.find(x=>x.kind==='product').data.wholesale,'12.25')
 assert.equal(v.masters.details.find(x=>x.kind==='party').data.bankTail,'0123')
})

