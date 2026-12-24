import type {DatabaseSync} from 'node:sqlite'
import {z} from 'zod'

// Shop details, saved years and the numbers each bill series starts from.
export const year=z.number().int().min(1900).max(2199)
export const business=z.strictObject({address:z.string().trim().max(300),gstin:z.string().trim().toUpperCase().regex(/^([A-Z0-9]{15})?$/),phone:z.string().trim().max(24)})
export const info=z.string().max(120)
export const legacyProfile=z.strictObject({year:year.optional(),alternate:info,fertilizer:info,wholesale:info,pesticide:info,seed:info,cotton:info,bank:info,branch:info,accountTail:z.string().max(4),ifsc:info})
export const accountNumber=z.string().regex(/^[0-9]{4,34}$/)
export const businessForm=business.extend({shop:z.string().trim().min(2).max(80).optional(),
 details:legacyProfile.omit({year:true,accountTail:true}).optional(),account:accountNumber.optional(),removeAccount:z.boolean().optional()})
export function legacyDetails(db:DatabaseSync){
 if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='business_extra'").get())return
 const row=db.prepare('SELECT data FROM business_extra WHERE id=1').get()
 return row?legacyProfile.parse(JSON.parse(String(row.data))):undefined
}
export function writeDetails(db:DatabaseSync,data?:z.infer<typeof legacyProfile>){
 db.exec('CREATE TABLE IF NOT EXISTS business_extra(id INTEGER PRIMARY KEY CHECK(id=1),data TEXT NOT NULL) STRICT')
 if(data)db.prepare('INSERT OR REPLACE INTO business_extra VALUES(1,?)').run(JSON.stringify(legacyProfile.parse(data)))
 else db.exec('DELETE FROM business_extra')
}
export const offsets=z.record(z.string().regex(/^[FPSO][RW]$/),z.number().int().min(0).max(999999999))
export function billingRows(db:DatabaseSync){
 if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='billing_start'").get())return []
 return db.prepare('SELECT period,data FROM billing_start').all().map(row=>({period:Number(row.period),bases:offsets.parse(JSON.parse(String(row.data)))}))
}
export function saveBases(db:DatabaseSync,period:number,bases:Record<string,number>){
 db.exec('CREATE TABLE IF NOT EXISTS billing_start(period INTEGER PRIMARY KEY,data TEXT NOT NULL) STRICT')
 db.prepare('INSERT INTO billing_start VALUES(?,?)').run(period,JSON.stringify(offsets.parse(bases)))
}
export const billingFor=(db:DatabaseSync,period:number)=>billingRows(db).find(row=>row.period===period)?.bases
export function profile(db:DatabaseSync){
 const p=db.prepare('SELECT address,gstin,phone,active FROM profile').get() as {address:string,gstin:string,phone:string,active:number|null}
 const years=db.prepare('SELECT start FROM years ORDER BY start DESC').all().map(r=>Number(r.start))
 const stats=db.prepare('SELECT count(*) AS files,coalesce(sum(records-deleted),0) AS records,coalesce(sum(deleted),0) AS deleted FROM staging').get() as {files:number,records:number,deleted:number}
 const log=db.prepare('SELECT created,kind,result FROM recovery ORDER BY id DESC LIMIT 10').all() as {created:string,kind:string,result:string}[]
 return {...p,billing:billingRows(db).find(row=>row.period===p.active)?.bases,legacyProfile:legacyDetails(db),years,stats:{...stats},log}
}
