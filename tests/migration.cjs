const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {fixture,table}=require('./legacy-fixture.cjs')
const {migration,readRows}=require('../build/desktop/migration')
function setup(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'shopdesk-preview-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 const data=fixture(dir),view={book:{people:[]},inventory:{products:[],lots:[]}}
 return {dir,data,view,run:()=>migration(dir,view)}
}
test('preview masks phones, skips deleted records and excludes private identity fields',t=>{
 const {run}=setup(t),r=run()
 assert.equal(r.rows.length,4);assert.equal(r.excluded,1)
 assert.equal(r.manifest.find(x=>x.file==='MASTER.DBF').deleted,1)
 assert.doesNotMatch(JSON.stringify(r),/1234567890|not-for-preview/)
 assert.deepEqual(r.rows.find(x=>x.section==='Farmers').issues,['Shared phone'])
 assert.deepEqual(r.rows.find(x=>x.section==='Batches').issues,[])
 assert.deepEqual(r.rows.find(x=>x.section==='Products').issues,[])
})
test('preview checks existing identities and repeated batches without modifying the workspace',t=>{
 const {dir,data,run,view}=setup(t)
 view.book.people.push({code:'S1',name:'other',phone:''});view.inventory.products.push({id:1,name:'other',sku:'K'})
 fs.writeFileSync(path.join(dir,'BATCH.dbf'),table([...data.BATCH,...data.BATCH]))
 const before=JSON.stringify(view),r=run()
 assert.equal(JSON.stringify(view),before)
 for(const flag of ['SKU conflict','Batch conflict','Account code conflict','Batch total differs'])assert.ok(r.rows.some(x=>x.issues.includes(flag)))
})
test('negative and mismatched stock, invalid dates and missing links remain flagged',t=>{
 const {dir,data,run}=setup(t)
 fs.writeFileSync(path.join(dir,'BATCH.dbf'),table([{...data.BATCH[0],STOCKQTY:-1,EXPDATE1:'20250230',BATCHNO:'NO'}]))
 const r=run();assert.equal(r.unmatched,2)
 for(const flag of ['Negative stock','Invalid dates','Batch movement mismatch'])assert.ok(r.rows.some(x=>x.issues.includes(flag)))
})
test('broken tables, missing columns and invalid financial years are rejected',t=>{
 const {dir,run}=setup(t)
 assert.throws(()=>readRows('MASTER',table([{CODE:'x'}])))
 assert.throws(()=>readRows('ITEM',Buffer.alloc(6)))
 fs.writeFileSync(path.join(dir,'SETUP.dbf'),table([{FIN_STRT:'20250401',FIN_END:'20270331'}]))
 assert.throws(run,/financial year/)
})
