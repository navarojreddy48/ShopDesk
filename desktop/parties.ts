import {priorClosing} from './closing'
import {DatabaseSync} from 'node:sqlite'
import {z} from 'zod'
import {Notice} from './inventory'
import {inYear} from './yearFilter'

const id=z.number().int().positive()
const minor=z.number().int().nonnegative().max(999999999999)
const money=z.string().trim().regex(/^\d{1,10}(\.\d{1,2})?$/).transform(s=>{
 const [whole,decimal='']=s.split('.')
 return Number(whole+decimal.padEnd(2,'0'))
})
const contact=z.strictObject({
 id,code:z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9._/-]{0,31}$/),
 name:z.string().trim().min(1).max(120),kind:z.enum(['Customer','Farmer','Supplier','Both','FarmerSupplier']),
 phone:z.string().trim().max(24).refine(p=>!p||(/^\+?[0-9 ()-]+$/.test(p)&&/^\d{6,15}$/.test(p.replace(/\D/g,'')))),
 village:z.string().trim().max(100),mandal:z.string().trim().max(100),address:z.string().trim().max(300),
 gstin:z.string().trim().toUpperCase().regex(/^([A-Z0-9]{15})?$/),credit:minor.nullable()
})
const opening=z.strictObject({
 party:id,period:z.number().int().min(1900).max(2199),revision:id,side:z.enum(['Debit','Credit']),
 amount:minor,reason:z.string().trim().min(1).max(180),created:z.iso.datetime()
})
export const bookSchema=z.strictObject({people:z.array(contact),entries:z.array(opening)})
export type Book=z.infer<typeof bookSchema>
const form=contact.extend({id:id.optional(),credit:z.union([z.literal('').transform(()=>null),money])})
const entryForm=opening.omit({created:true}).extend({amount:money,closing:z.string().optional()})
export function migrateBook(db:DatabaseSync){
 db.exec('BEGIN IMMEDIATE')
 try{
 db.exec(`
 CREATE TABLE parties(
 id INTEGER PRIMARY KEY,code TEXT NOT NULL UNIQUE,name TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('Customer','Farmer','Supplier','Both','FarmerSupplier')),
 phone TEXT NOT NULL,village TEXT NOT NULL,mandal TEXT NOT NULL,address TEXT NOT NULL,
 gstin TEXT NOT NULL,credit INTEGER CHECK(credit>=0)
 ) STRICT;
 CREATE INDEX party_names ON parties(name COLLATE NOCASE);
 CREATE TABLE openings(
 party INTEGER NOT NULL REFERENCES parties(id),period INTEGER NOT NULL REFERENCES years(start),
 revision INTEGER NOT NULL CHECK(revision>0),side TEXT NOT NULL CHECK(side IN ('Debit','Credit')),
 amount INTEGER NOT NULL CHECK(amount>=0),reason TEXT NOT NULL,created TEXT NOT NULL,
 PRIMARY KEY(party,period,revision)
 ) STRICT;
 CREATE INDEX year_openings ON openings(period,party,revision);
 PRAGMA user_version=5; COMMIT;`)
 }catch(e){db.exec('ROLLBACK');throw e}
}
export function book(db:DatabaseSync,all=false):Book{
 return {people:db.prepare('SELECT * FROM parties ORDER BY name COLLATE NOCASE,id').all(),
 entries:db.prepare('SELECT * FROM openings '+(all?'':'WHERE period=(SELECT active FROM profile)')+' ORDER BY party,period,revision').all()} as unknown as Book
}
function insertEntry(db:DatabaseSync,a:Book['entries'][number]){
 db.prepare('INSERT INTO openings VALUES(?,?,?,?,?,?,?)').run(a.party,a.period,a.revision,a.side,a.amount,a.reason,a.created)
}
export function restoreBook(db:DatabaseSync,b:Book){
 const insert=db.prepare('INSERT INTO parties VALUES(?,?,?,?,?,?,?,?,?,?)')
 for(const p of b.people)insert.run(p.id,p.code,p.name,p.kind,p.phone,p.village,p.mandal,p.address,p.gstin,p.credit)
 const versions=new Map<string,number>()
 for(const a of b.entries){
  const k=a.party+'/'+a.period
  if((versions.get(k)||0)+1!==a.revision)throw Error('Incomplete opening history')
  versions.set(k,a.revision)
  insertEntry(db,a)
 }
}
export function writeBook(db:DatabaseSync,cmd:'party'|'opening',input:unknown){
 if(cmd==='party'){
  const a=form.parse(input)
  const existing=a.id?db.prepare('SELECT code FROM parties WHERE id=?').get(a.id):undefined
  if(a.id&&existing?.code!==a.code)throw new Notice('This account code cannot be changed.')
  if(db.prepare('SELECT id FROM parties WHERE code=? AND id<>?').get(a.code,a.id||0))throw new Notice('That account code is already in use. Choose a different code.')
  if(a.id&&['Farmer','Customer'].includes(a.kind)&&db.prepare('SELECT 1 FROM purchase_docs WHERE party=?').get(a.id))throw new Notice('A supplier with posted transactions must keep a supplier account type.')
  if(a.id&&a.kind==='Supplier'&&db.prepare('SELECT 1 FROM sales WHERE party=?').get(a.id))throw new Notice('A customer with sales must retain customer access in the directory.')
  const values=[a.name,a.kind,a.phone,a.village,a.mandal,a.address,a.gstin,a.credit]
  if(a.id)db.prepare('UPDATE parties SET name=?,kind=?,phone=?,village=?,mandal=?,address=?,gstin=?,credit=? WHERE id=?').run(...values,a.id)
  else db.prepare('INSERT INTO parties VALUES(NULL,?,?,?,?,?,?,?,?,?)').run(a.code,...values)
  return (a.id?'Edited':'Added')+' account '+a.code
 }
 const {closing,...a}=entryForm.parse(input)
 if(closing!==undefined){
  const current=priorClosing(db,a.period)[a.party]
  if(current!==closing||String(a.side==='Debit'?a.amount:-a.amount)!==closing)
   throw new Notice('Previous closing changed. Review the balance again.')
 }
 if(db.prepare('SELECT active FROM profile').get()?.active!==a.period)throw new Notice('Select the correct financial year before recording a balance.')
 const p=db.prepare("SELECT code FROM parties p LEFT JOIN master_details m ON m.id=p.id AND m.kind='party' WHERE p.id=? AND "+inYear).get(a.party,a.period,a.period,a.period,a.period)
 if(!p)throw new Notice('Account unavailable.')
 const prev=db.prepare('SELECT * FROM openings WHERE party=? AND period=? ORDER BY revision DESC LIMIT 1').get(a.party,a.period)
 if(a.revision!==Number(prev?.revision||0)+1)throw new Notice('The opening balance has changed. Review it and try again.')
 if(prev&&a.amount===prev.amount&&(!a.amount||prev.side===a.side))throw new Notice('This opening is already recorded.')
 insertEntry(db,{...a,created:new Date().toISOString()})
 return 'Opening '+p.code+' / FY '+a.period+' / revision '+a.revision
}
