const test=require('node:test'),assert=require('node:assert/strict')
const {matching,transactions,emptyFilter}=require('../build/shared/history')
function fixture(){
 return {cash:[{kind:'Supplier method',payment:3,account:'Cash'},{kind:'Supplier method',payment:3,account:'Bank'}],
 book:{people:[{id:1,name:'Supplier',code:'S1'}]},inventory:{products:[{id:1,sku:'A',name:'Seed',unit:'kg'}],lots:[{id:1,product:1,number:'Batch-9'}]},
 purchases:{docs:['Receipt','Bill','Payment'].map((kind,i)=>({kind,id:i+1,ref:'DOC-'+i,date:'2025-06-0'+(i+1),party:1,note:''})),lines:[{document:1,id:1,lot:1,quantity:1000,amount:0},{document:2,id:2,lot:1,source:1,quantity:1000,amount:10000},{document:3,id:3,lot:null,quantity:0,amount:8000}]},
 sales:[{number:'SR-1',customer:'Farmer',details:[{name:'Seed',sku:'X',unit:'kg',batch:'Batch-9'}],draft:{request:'one',date:'2025-06-04',lines:[{quantity:'1'}]},result:{total:10000,due:6000,upi:4000,lines:[{total:10000}]}}],
 settlements:[{input:{invoice:'SR-1',kind:'Collect',method:'Bank'},value:6000,parts:[]}]}
}
test('purchase retrieval respects source, batch, dates and latest payment assignment',()=>{
 const rows=transactions(fixture(),true)
 const find=f=>matching(rows,{...emptyFilter,...f}).map(x=>x.ref)
 assert.deepEqual(find({query:'batch-9'}),['DOC-1','DOC-0'])
 assert.deepEqual(find({query:'DOC-0',status:'Bill'}),['DOC-1'])
 assert.deepEqual(find({method:'Bank'}),['DOC-2'])
 assert.deepEqual(find({method:'Cash'}),[])
 assert.deepEqual(find({from:'2025-06-02',to:'2025-06-02'}),['DOC-1'])
})
test('sales history preserves checkout credit while showing later payment and current status',()=>{
 const rows=transactions(fixture(),false)
 for(const method of ['Credit','UPI','Bank'])assert.equal(matching(rows,{...emptyFilter,query:'farmer',method,status:'Paid'})[0].net,0)
 assert.equal(matching(rows,{...emptyFilter,status:'Unpaid'}).length,0)
})
