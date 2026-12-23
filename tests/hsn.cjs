const {Store}=require('../build/desktop/store')
const {DatabaseSync}=require('node:sqlite')
const assert=require('node:assert/strict')
const {test}=require('node:test')
const path=require('node:path'),fs=require('node:fs'),os=require('node:os')
test('HSN startup recovery, backup and idempotence',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'shopdesk-hsn-')),file=path.join(dir,'test.sqlite')
 const store=new Store(file)
 const sql=new DatabaseSync(file)
 t.after(()=>{sql.close();store.close();fs.rmSync(dir,{recursive:true,force:true})})
 const ok=(k,v)=>{const r=store.dispatch(k,v);assert.ok(!r.error,r.error);return r.view}
 ok('setup',{shop:'Demo',name:'owner',password:'demo-test-123'})
 ok('year',{start:2026})
 const rows=[]
 for(const sku of ['A','B','C','D','E']){
  const product={name:sku,sku,category:'Fertilizer',unit:'kg',barcode:'',technical:'',manufacturer:'',hsn:sku==='B'?'3456':'',buy:'70',sell:'100',minimum:'2'}
  ok('product',product)
  const id=rows.length+1
  sql.prepare("INSERT OR REPLACE INTO master_details VALUES('product',?,?)").run(id,JSON.stringify({id,kind:'product',period:2026,data:{}}))
  rows.push({ITEMCODE:sku,DESC:sku,HSNCODE:sku==='A'?'3105901':sku==='E'?'3105':''})
 }
 const prior=rows.map(r=>({...r,HSNCODE:'31059010',DESC:r.DESC==='C'?'different':r.DESC}))
 const open=()=>({close(){},read:(y,k)=>k!=='ITEM'?[]:y===2026?rows:y===2020?prior:y===2019?[{...prior[3],HSNCODE:'1111'}]:[]})
 const backup=store.recovery.save.bind(store.recovery)
 store.recovery.save=()=>{throw Error('backup failed')}
 assert.throws(()=>store.reconcileHsn(open),/backup failed/)
 assert.equal(sql.prepare("select hsn from products where id=1").get().hsn,'')
 store.recovery.save=backup
 assert.equal(store.reconcileHsn(open),true)
 assert.deepEqual(ok('status').inventory.products.sort((a,b)=>a.id-b.id).map(p=>p.hsn),['31059010','3456','','','3105'])
 assert.ok(ok('status').backups.some(x=>x.includes('safety')))
 assert.equal(store.reconcileHsn(open),false)
})

test('catalogue uses matching product and technical details and protects conflicts',t=>{
 const {matchedHsn,readCatalogue}=require('../build/desktop/hsn2026')
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'shopdesk-catalogue-')),file=path.join(dir,'catalogue.json')
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 assert.equal(readCatalogue(file).size,0)
 fs.writeFileSync(file,JSON.stringify([['DEMO1','Demo cotton','COTTON','S','450','GR','01020304']]))
 const list=readCatalogue(file),item={ITEMCODE:'demo1',DESC:'Demo cotton',ITEMGROUP:'S',PACKING:'450',UOM:'GR'}
 assert.equal(matchedHsn(item,'COTTON','Seed',list),'01020304')
 assert.equal(matchedHsn(item,'SEEDS','Seed',list),'')
 assert.equal(matchedHsn({...item,DESC:'different'},'COTTON','Seed',list),'')
 assert.equal(matchedHsn(item,'COTTON','Pesticide',list),'')
 assert.equal(matchedHsn(item,'COTTON','Seed',new Map()),'')
 fs.writeFileSync(file,JSON.stringify([['DEMO1','Demo cotton','COTTON','S','450','GR','12']]))
 assert.throws(()=>readCatalogue(file))
})
