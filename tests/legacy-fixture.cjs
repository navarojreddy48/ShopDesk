const fs=require('node:fs'),path=require('node:path')
function table(rows){
 const fields=Object.keys(rows[0]).filter(x=>x!=='deleted'),h=33+fields.length*32,w=1+fields.length*20
 const b=Buffer.alloc(h+w*rows.length)
 b[0]=3;b.writeUInt32LE(rows.length,4);b.writeUInt16LE(h,8);b.writeUInt16LE(w,10);b[h-1]=13
 fields.forEach((f,i)=>{b.write(f,32+i*32);b[43+i*32]=67;b[48+i*32]=20})
 rows.forEach((r,i)=>{const p=h+i*w;b[p]=r.deleted?42:32;fields.forEach((f,j)=>b.write(String(r[f]??'').padEnd(20),p+1+j*20,20))})
 return b
}
function fixture(dir){
 fs.mkdirSync(dir,{recursive:true})
 const data={
 SETUP:[{FIN_STRT:'20250401',FIN_END:'20260331',USER_PASS:'not-for-preview'}],
 PARTY:[{PARNAME:'Sample farmer',CITY:'Town',PHONENO:'1234567890',AADHARNO:'not-for-preview'}],
 MASTER:[{CODE:'S1',TYPE:'Supplier',DESC:'Demo supplier',PHONE1:'1234567890',CITY:'Town'},{TYPE:'Cash'},{TYPE:'Customer',deleted:true}],
 ITEM:[{ITEMCODE:'K',DESC:'Test product',ITEMGROUP:'S',UOM:'kg',STOCK:4,OPBALQTY:5,PACKING:'1 kg',TECHCODE:''}],
 BATCH:[{ITEMCODE:'K',BATCHNO:'B1',OPQTY:'',STOCKQTY:4,MFGDATE1:'20250101',EXPDATE1:'20270101'}],
 SALES2:[{ITEMCODE:'K',BATCHNO:'B1',TYPE:'OP',QTY:5},{ITEMCODE:'K',BATCHNO:'B1',TYPE:'SV',QTY:1}]}
 for(const [k,list] of Object.entries(data))fs.writeFileSync(path.join(dir,k+'.dbf'),table(list))
 return data
}
module.exports={fixture,table}
