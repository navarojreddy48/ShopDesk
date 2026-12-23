const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {fixture}=require('./legacy-fixture.cjs')
const {importLegacy,archivePage}=require('../build/desktop/legacy')
const vault={encryptString:s=>Buffer.from(s),decryptString:b=>b.toString()}
function setup(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'shopdesk-archive-'))
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 const dir=path.join(root,'LGF2526'),file=path.join(root,'legacy.sqlite')
 fixture(dir)
 const run=()=>importLegacy(root,file,'test',vault)
 const read=(opts={},scope='test')=>archivePage(file,scope,vault,{folder:'LGF2526',table:'MASTER',mode:'Active',search:'',page:0,...opts})
 return {run,read,file,dir}
}
test('preserve deleted records and reject changed sources without replacing prior data',t=>{
 const {run,read,dir}=setup(t)
 assert.equal(run().records,9);assert.equal(run().existing,true)
 assert.equal(read({mode:'Deleted'}).matches,1)
 assert.equal(read().matches,2)
 fs.appendFileSync(path.join(dir,'MASTER.dbf'),'x')
 assert.throws(run,/differs/)
 assert.equal(read({mode:'All'}).matches,3)
})
test('legacy content is encrypted and scoped, sensitive columns hidden, corruption detected',t=>{
 const {run,read,file}=setup(t)
 run()
 assert.equal(fs.readFileSync(file).includes('Sample farmer'),false)
 assert.throws(()=>read({},'other'),/workspace/)
 assert.equal(read({table:'SETUP'}).rows.length,0)
 assert.equal(read({table:'PARTY',search:'not-for-preview'}).matches,0)
 assert.equal(read({table:'PARTY',search:'farmer'}).matches,1)
 const db=new (require('node:sqlite').DatabaseSync)(file)
 db.exec("UPDATE legacy SET payload=zeroblob(length(payload)) WHERE name='MASTER'");db.close()
 assert.throws(()=>read())
})
