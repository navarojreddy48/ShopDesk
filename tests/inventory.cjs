const test=require('node:test'),assert=require('node:assert/strict')
const {Store}=require('../build/desktop/store')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {randomUUID,scryptSync,randomBytes,createCipheriv}=require('node:crypto')
const {DatabaseSync}=require('node:sqlite')
const password='sample-owner-password'
const prod={name:'Demo seed',sku:'s01',category:'Seed',unit:'kg',barcode:'000123',technical:'Demo',manufacturer:'Demo farm',hsn:'0123',buy:'0.123',sell:'10.9',minimum:'2.05'}
const lot={number:'batch 1',made:'2025-01-01',expiry:'2027-01-01',product:1}
const move=(kind='Opening',quantity='10.005',period=2025)=>({kind,quantity,lot:1,period,reason:'Stock count',request:randomUUID()})
function start(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'shopdesk-stock-')),file=path.join(dir,'stock.sqlite')
 const db=new Store(file)
 t.after(()=>{db.close();fs.rmSync(dir,{recursive:true,force:true})})
 const ok=(...args)=>{const r=db.dispatch(...args);assert.ok(!r.error,r.error);return r.view}
 const deny=(...args)=>assert.ok(db.dispatch(...args).error)
 ok('setup',{shop:'Demo',name:'owner',password});ok('year',{start:2025});ok('product',prod);ok('lot',lot)
 return {ok,deny,db,file}
}
test('exact scaled rates, unique SKU and barcode, stable units and lot dates',t=>{
 const {ok,deny}=start(t)
 const p=ok('status').inventory.products[0]
 assert.equal(p.buy,123);assert.equal(p.sell,10900);assert.equal(p.minimum,2050);assert.equal(p.hsn,'0123')
 deny('product',{...prod,barcode:''});deny('product',{...prod,sku:'S02'})
 deny('product',{...prod,id:1,unit:'L'});deny('product',{...prod,id:1,buy:'1.0005'})
 deny('lot',{...lot,number:'BATCH 1'});deny('lot',{...lot,number:'B2',expiry:'2024-01-01'})
 deny('lot',{...lot,number:'B2',expiry:'2025-02-30'})
 assert.equal(ok('product',{...prod,id:1,name:'Updated'}).inventory.products[0].name,'Updated')
})
test('opening once, retry deduplication, independent lots and years',t=>{
 const {ok,deny}=start(t)
 const first=move()
 ok('move',first);assert.equal(ok('move',first).inventory.moves.length,1)
 deny('move',{...first,quantity:'1'});deny('move',move())
 deny('move',move('Decrease','10.006'));deny('move',move('Increase','0'))
 ok('move',move('Decrease','10.005'))
 ok('lot',{...lot,number:'B2'});deny('move',{...move('Decrease','1'),lot:2})
 ok('move',{...move(),lot:2})
 assert.equal(ok('year',{start:2026}).inventory.moves.length,0)
 deny('move',move());ok('move',move('Opening','1',2026))
 assert.equal(ok('year',{start:2025}).inventory.moves.length,3)
 ok('logout');deny('product',prod);deny('lot',lot);deny('move',move())
 assert.ok(!ok('status').inventory)
})
test('encrypted backup restores catalogue and movements across years and allows safety rollback',t=>{
 const {ok}=start(t)
 ok('move',move());ok('year',{start:2026});ok('move',move('Increase','8',2026))
 const file=ok('backup').backups[0]
 ok('product',{...prod,id:1,name:'Edited'});ok('move',move('Decrease','3',2026))
 const preview=ok('preview',{file,password}).preview
 assert.equal(preview.products,1);assert.equal(preview.movements,2)
 const v=ok('restore',{confirm:'RESTORE',password})
 assert.equal(v.inventory.products[0].name,prod.name);assert.equal(v.inventory.moves[0].quantity,8000)
 assert.equal(ok('year',{start:2025}).inventory.moves[0].quantity,10005)
 ok('preview',{file:v.backups.find(f=>f.includes('safety')),password})
 assert.equal(ok('restore',{confirm:'RESTORE',password}).inventory.moves.length,2)
})
test('legacy snapshot cannot erase stock',t=>{
 const {ok,deny,file,db}=start(t)
 const other=new DatabaseSync(file)
 const id=other.prepare('SELECT identity FROM profile').get().identity;other.close()
 const s={schema:3,identity:id,shop:'Old shop',owner:'owner',created:new Date().toISOString(),business:{address:'',gstin:'',phone:''},years:[],active:null,staging:[],events:[]}
 const k=scryptSync(password,'ShopDesk-v3:'+id,32,{N:32768,r:8,p:2,maxmem:64*1024*1024}),iv=randomBytes(12)
 const c=createCipheriv('aes-256-gcm',k,iv);c.setAAD(Buffer.from(id))
 const data=Buffer.concat([c.update(JSON.stringify(s)),c.final()])
 const target=path.join(path.dirname(file),'prior.shopdesk')
 fs.writeFileSync(target,Buffer.concat([Buffer.from(id),iv,c.getAuthTag(),data]))
 assert.match(db.dispatch('external',{password},target).error,/lacks inventory/)
 deny('restore',{confirm:'RESTORE',password})
 assert.equal(ok('status').inventory.lots.length,1)
})
test('version 3 upgrade preserves shop, owner and period',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'shopdesk-v3-')),file=path.join(dir,'test.sqlite')
 const db=new DatabaseSync(file)
 db.exec("CREATE TABLE years(start INTEGER PRIMARY KEY);INSERT INTO years VALUES(2024);CREATE TABLE workspace(id,shop,name,digest);CREATE TABLE profile(address,gstin,phone,active,identity);INSERT INTO profile VALUES('','','',2024,'demo');CREATE TABLE recovery(id,created,kind,result);CREATE TABLE staging(records,deleted);CREATE TABLE audit(id INTEGER PRIMARY KEY,time TEXT DEFAULT CURRENT_TIMESTAMP,actor,action);PRAGMA user_version=3")
 db.prepare('INSERT INTO workspace VALUES(1,?,?,?)').run('Demo','owner',require('@node-rs/argon2').hashSync(password))
 db.close()
 const updated=new Store(file)
 t.after(()=>{updated.close();fs.rmSync(dir,{recursive:true,force:true})})
 const v=updated.dispatch('login',{name:'owner',password}).view
 assert.equal(v.shop,'Demo');assert.equal(v.profile.active,2024);assert.equal(v.inventory.products.length,0)
})

test('FIFO handles replenished batches, manual choice and missing invoice details',()=>{
 const {allocate,remainingLayers,printedDetails}=require('../build/shared/stockFlow')
 const moves=[[1,5],[2,6],[1,4],[1,-4]].map(([lot,n],id)=>({lot,id,kind:n<0?'Decrease':'Increase',quantity:Math.abs(n)*1000}))
 const layers=remainingLayers(moves,new Set())
 assert.deepEqual([...allocate(layers,new Set([1,2]),8000)],[[1,2000],[2,6000]])
 assert.equal(allocate(layers,new Set([1]),6000),undefined)
 assert.equal(printedDetails({batch:'UNNUMBERED-22',made:'',expiry:''}),'')
 assert.equal(printedDetails({batch:'[NO BATCH]',expiry:''}),'')
 assert.equal(printedDetails({batch:'B1',expiry:''}),'B1')
})

test('verified physical counts are atomic, year-scoped, repeat-safe and recoverable',t=>{
 const {ok,deny}=start(t)
 ok('move',move())
 ok('lot',{...lot,number:'Batch 2'})
 const a={lot:1,expected:10005,actual:'0',request:randomUUID()}
 const b={lot:2,expected:0,actual:'1.125',request:randomUUID()}
 const batch={kind:'Count',period:2025,reason:'Verification',rows:[a,b]}
 deny('move',{...batch,period:2026})
 deny('move',{...batch,rows:[a,a]})
 deny('move',{...batch,rows:[a,{...b,actual:'-2'}]})
 deny('move',{...batch,rows:[a,{...b,expected:500}]})
 assert.equal(ok('status').inventory.moves.length,1)
 const result=ok('move',batch)
 assert.deepEqual(result.inventory.moves.slice(-2).map(x=>[x.kind,x.quantity]),[['Decrease',10005],['Increase',1125]])
 deny('move',batch)
 ok('move',{...batch,rows:[{...b,expected:1125,request:randomUUID()}]})
 assert.equal(ok('status').inventory.moves.length,3)
 ok('check')
 const file=ok('backup').backups[0]
 ok('preview',{file,password})
 assert.equal(ok('restore',{password,confirm:'RESTORE'}).inventory.moves.length,3)
})
const {stockReview}=require('../build/shared/stockReview')
const day='2025-11-01'
function sampleStock(){
 const products=[1,2,3].map(id=>({id,sku:'P'+id,unit:'bag',minimum:id===3?2000:0}))
 const lots=[-1,0,30,31,60,61,90,91,null].map((n,i)=>({id:i+1,number:'B'+i,product:i<7?1:i===7?2:3,expiry:n===null?'':new Date(Date.parse(day)+86400000*n).toISOString().slice(0,10)}))
 return {profile:{active:2025},inventory:{products,lots,moves:lots.map(b=>({period:2025,kind:'Opening',lot:b.id,quantity:1000}))}}
}
test('alerts stop at 90 days and exclude empty and undated stock',()=>{
 const v=sampleStock()
 assert.deepEqual(stockReview(v,day).expiry.map(x=>x.left),[-1,0,30,31,60,61,90])
 v.inventory.moves.push({period:2025,kind:'Decrease',lot:3,quantity:1000})
 assert.equal(stockReview(v,day).expiry.length,6)
 assert.equal(stockReview(v,day).items[0].usable,5000)
})
test('net demand includes matched archive sales, excludes voids, reverses returns and rounds up packs',()=>{
 const v=sampleStock()
 const draft={period:2025,date:day,lines:[{lot:8,quantity:'3.25'}]}
 v.sales=[{number:'a',draft},{number:'b',draft}]
 v.settlements=[{input:{kind:'Cancel',invoice:'b',date:day}},{input:{kind:'Return',invoice:'a',date:day},parts:[{index:0,units:1000}]}]
 v.masters={details:[{period:2025,kind:'product',id:2}]}
 v.originals=[{date:day,type:'SV',details:[{sku:'P2',qty:'2'},{sku:'P1',qty:'2'}]}]
 const x=stockReview(v,day)
 assert.equal(x.items[0].sold,0)
 assert.equal(x.items[1].sold,4250)
 assert.equal(x.items[1].order,4000)
 assert.equal(x.items[2].order,1000)
 assert.equal(stockReview(v,day,90,60).items[1].order,8000)
})
test('dead stock excludes recent receipts and short observation windows',()=>{
 const v=sampleStock()
 v.purchases={docs:[{id:1,date:day,kind:'Bill'}],lines:[{lot:8,document:1}]}
 assert.deepEqual(stockReview(v,day).dead.map(x=>x.p.id),[1,3])
 assert.equal(stockReview(v,'2025-04-03').dead.length,0)
})
