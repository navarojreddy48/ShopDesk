import {DatabaseSync} from 'node:sqlite'
import {z} from 'zod'
import {Notice} from './inventory'
import {accountFields,itemFields,formats,directories} from '../shared/master'
const code=z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9._/-]{0,31}$/)
const record=z.strictObject({kind:z.enum(directories),code,name:z.string().trim().min(1).max(120),hsn:z.string().regex(/^(?:[0-9]{4}|[0-9]{6}|[0-9]{8})?$/),active:z.boolean()})
const exactBuy=z.string().regex(/^\d{1,9}(\.\d{1,6})?$/)
const detail=z.strictObject({exactBuy:exactBuy.optional(),period:z.number().int().min(1900).max(2199).optional(),through:z.number().int().min(1900).max(2199).optional(),kind:z.enum(['party','product']),id:z.number().int().positive(),data:z.record(z.string(),z.string().trim().max(120))})
export const masterSchema=z.strictObject({records:z.array(record),details:z.array(detail)})
export type Masters=z.infer<typeof masterSchema>
export function migrateMaster(db:DatabaseSync){
 db.exec('BEGIN IMMEDIATE')
 try{db.exec(`CREATE TABLE master_records(kind TEXT,code TEXT,snapshot TEXT NOT NULL,PRIMARY KEY(kind,code)) STRICT;
 CREATE TABLE master_details(kind TEXT,id INTEGER,snapshot TEXT NOT NULL,PRIMARY KEY(kind,id)) STRICT;
 PRAGMA user_version=11;COMMIT`)}catch(e){db.exec('ROLLBACK');throw e}
}
export function masters(db:DatabaseSync):Masters{
 const records=db.prepare('SELECT snapshot FROM master_records ORDER BY kind,code').all().map(r=>record.parse(JSON.parse(String(r.snapshot))))
 const details=db.prepare('SELECT snapshot FROM master_details ORDER BY kind,id').all().map(r=>detail.parse(JSON.parse(String(r.snapshot))))
 return {records,details}
}
export function writeMaster(db:DatabaseSync,input:unknown){
 const {edit,...a}=record.extend({edit:z.boolean()}).parse(input)
 if(a.kind!=='Technical'&&a.hsn)throw new Notice('Only technical records have HSN codes.')
 const exists=db.prepare('SELECT 1 FROM master_records WHERE kind=? AND code=?').get(a.kind,a.code)
 if(!!exists!==edit)throw new Notice(edit?'Record unavailable.':'That code already exists.')
 db.prepare('INSERT OR REPLACE INTO master_records VALUES(?,?,?)').run(a.kind,a.code,JSON.stringify(a))
 return (edit?'Updated ':'Added ')+a.kind+' '+a.code
}
export function saveDetail(db:DatabaseSync,input:unknown,restore=false){
 const a=detail.parse(input),party=a.kind==='party'
 const target=db.prepare(party?'SELECT id FROM parties WHERE id=?':'SELECT id FROM products WHERE id=?').get(a.id)
 if(!target)throw new Notice('Missing account or item.')
 const prior=db.prepare('SELECT snapshot FROM master_details WHERE kind=? AND id=?').get(a.kind,a.id)
 if(restore&&prior)throw new Notice('Duplicate master detail.')
 const saved=prior?detail.parse(JSON.parse(String(prior.snapshot))):undefined
 if(saved?.period)a.period=saved.period
 if(saved?.through)a.through=saved.through
 const old=saved?.data||{}
 const fields=party?accountFields:itemFields
 for(const [k,v] of Object.entries(a.data)){
  if((party?['Place','Broker']:['Technical']).includes(k)){
   if(!v)continue
   const linked=db.prepare('SELECT snapshot FROM master_records WHERE kind=? AND code=?').get(k,v)
   if(!linked||(!restore&&!JSON.parse(String(linked.snapshot)).active&&old[k]!==v))throw new Notice('Choose an available '+k+' code.')
  }else if(!Object.hasOwn(fields,k)||(v&&formats[k]&&!new RegExp('^'+formats[k]+'$').test(v)))throw new Notice('Check the master fields.')
 }
 if(Number(a.data.gst)>100||a.data.wholesale&&Number(a.data.wholesale)<=0||a.data.conversion&&Number(a.data.conversion)<=0)throw new Notice('Use GST up to 100% and positive wholesale and conversion values.')
 db.prepare('INSERT OR REPLACE INTO master_details VALUES(?,?,?)').run(a.kind,a.id,JSON.stringify(a))
}
// Inventory valuations use thousandths. Retain finer invoice precision for entry.
function productPrice(raw:string){
 const [whole,fraction='']=exactBuy.parse(raw).split('.')
 const scaled=Math.floor((Number(whole+fraction.padEnd(6,'0'))+500)/1000)
 if(scaled>999999999999)throw new Notice('Purchase rate exceeds the product limit.')
 return {scaled,exactBuy:/[1-9]/.test(fraction.slice(3))?raw:undefined}
}
export function rememberBuy(db:DatabaseSync,id:number,rate:string){
 const {scaled,exactBuy}=productPrice(rate)
 db.prepare('UPDATE products SET buy=? WHERE id=?').run(scaled,id)
 const old=db.prepare("SELECT snapshot FROM master_details WHERE kind='product' AND id=?").get(id)
 if(old||exactBuy){
  const entry=old?JSON.parse(String(old.snapshot)):{kind:'product',id,data:{}}
  db.prepare("INSERT OR REPLACE INTO master_details VALUES('product',?,?)").run(id,JSON.stringify({...entry,exactBuy}))
 }
}
export function related(db:DatabaseSync,kind:'product'|'party',input:unknown,write:(data:unknown)=>string|undefined){
 if(!input||typeof input!=='object'||!('extra' in input))return write(input)
 const {extra,...base}=input
 const price=kind==='product'&&'buy' in base&&typeof base.buy==='string'?productPrice(base.buy):undefined
 const message=write(price?{...base,buy:String(price.scaled/1000)}:base)
 const id=(base as {id?:number}).id??Number(db.prepare('SELECT last_insert_rowid() id').get()!.id)
 saveDetail(db,{kind,id,data:extra,exactBuy:price?.exactBuy})
 return message
}
export function restoreMasters(db:DatabaseSync,m:Masters){
 for(const r of m.records)writeMaster(db,{...r,edit:false})
 for(const d of m.details)saveDetail(db,d,true)
}
