const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto')
const {Store}=require('../build/desktop/store')
const {calculate}=require('../build/shared/sales')
const {DatabaseSync}=require('node:sqlite')
const password='test-owner-021345'
const item={sku:'P001',name:'Sample',category:'Pesticide',unit:'kg',barcode:'',technical:'',manufacturer:'',hsn:'1234',buy:'70',sell:'100',minimum:'2'}
const cust={code:'F01',name:'Test farmer',kind:'Farmer',phone:'',village:'Demo',mandal:'',address:'',gstin:'',credit:'150'}
const line=(opts={})=>({lot:1,quantity:'1',rate:'100',discount:'0',gst:'0',...opts})
const sale=(opts={})=>({request:crypto.randomUUID(),period:2025,date:'2025-10-01',party:1,series:'PR',tax:'Local',place:'36 Telangana',inclusive:true,round:false,discount:'0',cash:'100',upi:'0',card:'0',lines:[line()],...opts})
function setup(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'shopdesk-sale-')),file=path.join(dir,'db.sqlite'),db=new Store(file)
 t.after(()=>{db.close();fs.rmSync(dir,{recursive:true,force:true})})
 const ok=(...args)=>{const r=db.dispatch(...args);assert.ok(!r.error,r.error);return r.view}
 const reject=d=>assert.ok(db.dispatch('sale',d).error)
 ok('setup',{shop:'Demo',name:'owner',password})
 ok('year',{start:2025});ok('party',cust);ok('product',{...item,extra:{gst:'0'}});ok('business',{address:'Demo',phone:'',gstin:'36ABCDEFGHIJKLM'})
 for(const [i,number] of ['A','B','C'].entries()){
  ok('lot',{number,product:1,made:'2025-06-01',expiry:i===2?'2025-08-01':'2027-08-01'})
  ok('move',{request:crypto.randomUUID(),lot:i+1,period:2025,kind:'Opening',reason:'Fixture',quantity:'5'})
 }
 return {db,file,ok,reject,state:()=>ok('status')}
}
const {account}=require('../build/shared/settlement')
const entry=(kind,revision,opts={})=>({invoice:'PR/2025/000001',request:crypto.randomUUID(),revision,kind,date:'2025-10-02',note:'Fixture',method:'',amount:'',quantities:['1'],...opts})
const payment=(kind,i,amount)=>entry(kind,i,{amount,method:'Cash',quantities:[]})
test('partial return, retries, stale and invalid entries',t=>{
 const {db,ok}=setup(t)
 ok('sale',sale({cash:'300',lines:[line({quantity:'3'})]}))
 const a=entry('Return',0)
 ok('settle',a)
 const v=ok('settle',a)
 assert.equal(v.inventory.moves.length,5)
 assert.equal(v.settlements.length,1)
 for(const bad of [{...a,note:'Changed'},entry('Return',0),entry('Cancel',1),entry('Return',1,{quantities:['3']}),entry('Return',1,{date:'2025-09-01'}),payment('Refund',1,'101')])assert.ok(db.dispatch('settle',bad).error)
})
test('collection releases credit and refund restores net balance after return and recovery',t=>{
 const {db,ok,reject}=setup(t)
 ok('sale',sale({cash:'0'}));reject(sale({cash:'0'}))
 assert.ok(db.dispatch('settle',payment('Collect',0,'101')).error)
 ok('settle',payment('Collect',0,'60'));ok('sale',sale({cash:'0'}))
 const v=ok('settle',entry('Return',1))
 assert.equal(account(v.sales[1],v.settlements).net,-6000)
 ok('settle',payment('Refund',2,'60'))
 const file=ok('backup').backups[0]
 ok('preview',{file,password})
 const r=ok('restore',{confirm:'RESTORE',password})
 assert.equal(r.settlements.length,3)
 assert.equal(account(r.sales[1],r.settlements).net,0)
})
test('cancel split tender and restore original batches only once',t=>{
 const {db,ok}=setup(t)
 ok('sale',sale({upi:'100',lines:[line(),line({lot:2})]}))
 const v=ok('settle',entry('Cancel',0,{quantities:['1','1']}))
 assert.equal(v.settlements[0].movements.length,2)
 assert.equal(account(v.sales[0],v.settlements).net,-20000)
 assert.ok(db.dispatch('settle',entry('Return',1,{quantities:['1','1']})).error)
 ok('settle',payment('Refund',1,'200'))
})
test('three partial credits reconcile tax and final rounding',t=>{
 const {ok}=setup(t)
 ok('product',{...item,id:1,extra:{gst:'18'}})
 ok('business',{address:'Example',phone:'',gstin:'37ABCDEFGHIJKLM'})
 const s=ok('sale',sale({tax:'Local',place:'37 Demo',lines:[line({quantity:'3',gst:'18',rate:'118.05'})],cash:'354',round:true})).sales[0]
 let v
 for(let i=0;i<3;i++)v=ok('settle',entry('Return',i))
 assert.equal(account(s,v.settlements).credited,s.result.total)
 for(const k of ['base','cg','sg'])assert.equal(v.settlements.reduce((n,e)=>n+e.parts[0][k],0),s.result.lines[0][k])
})
test('failed movement link rolls back credit and inventory',t=>{
 const {db,ok,file}=setup(t)
 ok('sale',sale())
 const sql=new DatabaseSync(file)
 try{
 sql.exec("CREATE TRIGGER fail BEFORE INSERT ON event_moves BEGIN SELECT RAISE(ABORT,'test'); END")
 assert.ok(db.dispatch('settle',entry('Return',0)).error)
 for(const [table,n] of [['sale_events',0],['moves',4]])assert.equal(sql.prepare('SELECT count(*) n FROM '+table).get().n,n)
 }finally{sql.close()}
})
test('each returned bag is credited at the price paid, never a paisa more',t=>{
 const {ok}=setup(t)
 ok('product',{...item,id:1,extra:{gst:'5'}})
 const s=ok('sale',sale({lines:[line({quantity:'3',gst:'5',rate:'266.50'})],cash:'700'})).sales[0]
 assert.equal(account(s,[]).status,'Part paid');assert.equal(account(s,[]).net,9950)
 let v;for(let i=0;i<3;i++)v=ok('settle',entry('Return',i))
 assert.deepEqual(v.settlements.map(e=>e.value),[26650,26650,26650])
 for(const k of ['base','cg','sg'])assert.equal(v.settlements.reduce((n,e)=>n+e.parts[0][k],0),s.result.lines[0][k])
 assert.ok(v.settlements.every(e=>e.at&&e.rule===2))
})
test('status is unpaid, part paid or paid',t=>{
 const {ok}=setup(t)
 let v=ok('sale',sale({cash:'0'}));const now=()=>account(v.sales[0],v.settlements).status
 assert.equal(now(),'Unpaid');v=ok('settle',payment('Collect',0,'60'));assert.equal(now(),'Part paid')
 v=ok('settle',payment('Collect',1,'40'));assert.equal(now(),'Paid')
})
