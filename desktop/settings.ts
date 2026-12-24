import {DatabaseSync} from 'node:sqlite'
import {z} from 'zod'

// Settings that belong to the business travel in backups. The rest describe this computer only.
const count=z.number().int().min(0).max(999999999)
const shapes={
 invoice:z.strictObject({logo:z.string().max(1500000).regex(/^(data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+)?$/),id:z.string().max(192),paper:z.enum(['A4','Half','A5','80']),telugu:z.boolean(),bank:z.boolean()}),
 idle:z.union([z.literal(0),z.literal(5),z.literal(10),z.literal(15),z.literal(30),z.literal(60)]),
 books:z.strictObject({through:z.iso.date()}),
 official:z.strictObject({accountant:z.string().trim().min(2).max(120),approved:z.iso.date(),started:z.iso.datetime()}),
 floors:z.record(z.string().regex(/^\d{4}\/[A-Z]{2}$/),count),
 numbering:z.strictObject({since:z.iso.datetime(),years:z.array(z.number().int())}),
 offsite:z.strictObject({folder:z.string().min(1).max(1000),sameDisk:z.boolean().nullable(),set:z.iso.datetime(),last:z.iso.datetime().optional(),file:z.string().max(200).optional(),failed:z.string().max(200).optional()}),
 // Printers belong to this computer, so the choice does not travel in backups.
 printer:z.string().max(300),
 version:z.string().max(40),
 held:z.literal(true)
}
type Shapes=typeof shapes
export type Settings={[K in keyof Shapes]:z.infer<Shapes[K]>}
export const portable=['invoice','idle','books','official','floors'] as const
export const portableSettings=z.strictObject({invoice:shapes.invoice,idle:shapes.idle,books:shapes.books,official:shapes.official,floors:shapes.floors}).partial()
export const preferenceInput=z.strictObject({invoice:shapes.invoice,idle:shapes.idle,printer:shapes.printer}).partial()
export const settingsTable='CREATE TABLE IF NOT EXISTS app_settings(name TEXT PRIMARY KEY,data TEXT NOT NULL) STRICT; CREATE TABLE IF NOT EXISTS secret_key(id INTEGER PRIMARY KEY CHECK(id=1),sealed BLOB NOT NULL) STRICT'

export function readSetting<K extends keyof Shapes>(db:DatabaseSync,name:K):Settings[K]|undefined{
 const row=db.prepare('SELECT data FROM app_settings WHERE name=?').get(name)
 return row?shapes[name].parse(JSON.parse(String(row.data))) as Settings[K]:undefined
}
export function writeSetting<K extends keyof Shapes>(db:DatabaseSync,name:K,value:Settings[K]|undefined){
 if(value===undefined)db.prepare('DELETE FROM app_settings WHERE name=?').run(name)
 else db.prepare('INSERT OR REPLACE INTO app_settings VALUES(?,?)').run(name,JSON.stringify(shapes[name].parse(value)))
}
export function exportSettings(db:DatabaseSync){
 return portableSettings.parse(Object.fromEntries(portable.flatMap(k=>{const x=readSetting(db,k);return x===undefined?[]:[[k,x]]})))
}
export function importSettings(db:DatabaseSync,saved:z.infer<typeof portableSettings>={}){
 const floors={...readSetting(db,'floors')}
 for(const [k,n] of Object.entries(saved.floors||{}))floors[k]=Math.max(n,floors[k]||0)
 for(const k of portable)if(k!=='floors'&&saved[k]!==undefined)writeSetting(db,k,saved[k] as never)
 writeSetting(db,'floors',floors)
}

// Numbers printed on paper must never be issued twice, even after an older backup is restored.
const eventPrefixes=['VD','CN','RC','RF']
export function lastNumber(db:DatabaseSync,key:string){
 const [year,series]=key.split('/'),floor=readSetting(db,'floors')?.[key]||0
 const used=eventPrefixes.includes(series)?
  db.prepare('SELECT max(CAST(substr(number,9) AS INTEGER)) AS n FROM sale_events WHERE number LIKE ?').get(series+'/'+year+'/%'):
  db.prepare('SELECT max(seq) AS n FROM sales WHERE period=? AND series=?').get(Number(year),series)
 return Math.max(floor,Number(used?.n||0))
}
export function lastNumbers(db:DatabaseSync,year:number){
 const used=db.prepare('SELECT DISTINCT series FROM sales WHERE period=?').all(year).map(r=>String(r.series))
 const known=Object.keys(readSetting(db,'floors')||{}).filter(k=>k.startsWith(year+'/')).map(k=>k.slice(5))
 return Object.fromEntries([...new Set([...used,...known,...eventPrefixes])].map(s=>[s,lastNumber(db,year+'/'+s)]).filter(([,n])=>n))as Record<string,number>
}
export function raiseFloors(db:DatabaseSync,values:Record<string,number>){
 const floors={...readSetting(db,'floors')}
 for(const [k,n] of Object.entries(values))floors[k]=Math.max(n,floors[k]||0)
 writeSetting(db,'floors',floors)
}
