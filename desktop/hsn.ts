import {matchedHsn} from './hsn2026'
import type {DatabaseSync} from 'node:sqlite'
type Row=Record<string,string>
type Reader={read:(year:number,table:string)=>Row[]}
export const hsnMarker='Legacy HSN reconciliation v5'
const valid=(s:string)=>/^[0-9]{4}([0-9]{2}){0,2}$/.test(s||'')
export function hsnChanges(db:DatabaseSync,reader:Reader){
 const lookup=db.prepare("SELECT p.id,p.name,p.hsn,p.technical,p.category FROM products p JOIN master_details d ON d.id=p.id AND d.kind='product' WHERE p.sku=? AND json_extract(d.snapshot,'$.period')=?")
 const history=new Map<string,Map<string,number>>()
 const changes=[]
 for(let year=2017;year<=2026;year++){
  const items=reader.read(year,'ITEM')
  const tech=new Map(reader.read(year,'TECH').filter(r=>r.TECHCODE).map(r=>[r.TECHCODE.toUpperCase(),r.HSNCODE]))
  const identity=(r:Row)=>JSON.stringify(['ITEMCODE','DESC','UOM','PACKING','TECHCODE'].map(k=>(r[k]||'').trim().toUpperCase()))
  for(const r of items){
   if(!r.ITEMCODE||!r.DESC)continue
   const sku=r.ITEMCODE.toUpperCase()+(year===2026?'':'-'+year)
   const product=lookup.get(sku,year)
   if(!product||product.name!==r.DESC||product.hsn)continue
   const old=history.get(identity(r))
   const raw=r.HSNCODE||'',technical=tech.get((r.TECHCODE||'').toUpperCase())||''
   let hsn=valid(raw)?raw:valid(technical)?technical:'',source=year
   if(!hsn&&old?.size===1){
    const [code,from]=Array.from(old)[0]
    if(!raw||(raw.length===7&&code.startsWith(raw))){hsn=code;source=from}
   }
   if(!hsn&&year===2026)hsn=matchedHsn(r,String(product.technical),String(product.category))
   if(hsn)changes.push({id:Number(product.id),sku,year,hsn,source})
  }
  for(const r of items)if(valid(r.HSNCODE)){
   const k=identity(r),codes=history.get(k)||new Map<string,number>()
   codes.set(r.HSNCODE,year);history.set(k,codes)
  }
 }
 return changes
}
export function applyHsn(db:DatabaseSync,changes:ReturnType<typeof hsnChanges>){
 const fill=db.prepare("UPDATE products SET hsn=? WHERE id=? AND sku=? AND hsn=''")
 for(const c of changes){
  if(!valid(c.hsn)||fill.run(c.hsn,c.id,c.sku).changes!==1)throw Error('Product changed during HSN import')
 }
 db.prepare('INSERT INTO audit(actor,action) VALUES(?,?)').run('ShopDesk',hsnMarker+' · '+changes.length+' products updated')
}
