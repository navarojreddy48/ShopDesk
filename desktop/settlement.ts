import {DatabaseSync} from 'node:sqlite'
import {z} from 'zod'
import {randomUUID} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import type {Invoice} from '../shared/sales'
import {account,plan,fiscalYear,type Entry,type Late} from '../shared/settlement'
import {supplierAccount} from '../shared/payables'
import type {View} from '../shared/types'
import {Notice,writeStock} from './inventory'
import {lastNumber} from './settings'
const input=z.strictObject({invoice:z.string().max(16),request:z.string().uuid(),revision:z.number().int().nonnegative(),
 kind:z.enum(['Return','Cancel','Collect','Refund']),date:z.iso.date(),note:z.string().trim().min(1).max(160),method:z.string().max(12),amount:z.string().max(15),quantities:z.array(z.string().max(14)).max(100),reverses:z.string().max(16).optional()})
const n=z.number().int().nonnegative()
export const eventSchema=z.array(z.strictObject({number:z.string().max(16),input,value:n,rounding:z.number().int(),rule:z.literal(2).optional(),at:z.iso.datetime().optional(),movements:z.array(n),parts:z.array(z.strictObject({index:n,units:n,base:n,cg:n,sg:n,ig:n}))}))
export function migrateEvents(db:DatabaseSync){
 db.exec('BEGIN IMMEDIATE')
 try{db.exec(`
 CREATE TABLE sale_events(number TEXT PRIMARY KEY,invoice TEXT NOT NULL REFERENCES sales(number),revision INTEGER NOT NULL,request TEXT NOT NULL UNIQUE,snapshot TEXT NOT NULL,UNIQUE(invoice,revision)) STRICT;
 CREATE TABLE event_moves(movement INTEGER PRIMARY KEY REFERENCES moves(id),number TEXT NOT NULL REFERENCES sale_events(number)) STRICT;
 PRAGMA user_version=8; COMMIT;`)}catch(e){db.exec('ROLLBACK');throw e}
}
export function entries(db:DatabaseSync,all=false,year?:number):Entry[]{
 if(all&&!year)return db.prepare('SELECT snapshot FROM sale_events ORDER BY rowid').all().map(r=>JSON.parse(String(r.snapshot)))
 const period=year??Number(db.prepare('SELECT active FROM profile').get()?.active||0)
 return db.prepare("SELECT snapshot FROM sale_events WHERE invoice IN (SELECT number FROM sales WHERE period=?) AND json_extract(snapshot,'$.input.date')<=? ORDER BY rowid").all(period,(period+1)+'-03-31').map(r=>JSON.parse(String(r.snapshot)))
}
const crossing=(db:DatabaseSync,saleYear:number)=>db.prepare("SELECT snapshot FROM sale_events WHERE invoice IN (SELECT number FROM sales WHERE period=?) AND json_extract(snapshot,'$.input.date')>? ORDER BY rowid").all(saleYear,(saleYear+1)+'-03-31').map((r):Entry=>JSON.parse(String(r.snapshot)))
// Entries posted next year against this year's invoices.
export const laterEntries=crossing
export function lateReturns(db:DatabaseSync,year:number):Late{
 const entries=crossing(db,year-1),earlier=db.prepare("SELECT snapshot FROM sale_events WHERE invoice=? AND json_extract(snapshot,'$.input.date')<? ORDER BY revision")
 const sales=[...new Set(entries.map(e=>e.input.invoice))].map(number=>{
  const sale:Invoice=JSON.parse(String(db.prepare('SELECT snapshot FROM sales WHERE number=?').get(number)!.snapshot))
  return {sale,returned:account(sale,earlier.all(number,year+'-04-01').map(r=>JSON.parse(String(r.snapshot)))).returned}
 })
 return {entries,sales}
}
function post(db:DatabaseSync,raw:unknown,restored?:Entry,view?:()=>View){
 const a=input.parse(raw)
 const existing=db.prepare('SELECT snapshot FROM sale_events WHERE request=?').get(a.request)
 if(existing){
  if(!restored&&isDeepStrictEqual(JSON.parse(String(existing.snapshot)).input,a))return ''
  throw new Notice('Duplicate request.')
 }
 const row=db.prepare('SELECT snapshot FROM sales WHERE number=?').get(a.invoice)
 if(!row)throw new Notice('Invoice unavailable.')
 const s:Invoice=JSON.parse(String(row.snapshot))
 const period=fiscalYear(a.date),late=period===s.draft.period+1
 const active=restored?undefined:db.prepare('SELECT active FROM profile').get()?.active
 if(!restored&&active!==s.draft.period&&!(late&&active===period))throw new Notice('Select the invoice year first.')
 if(active===period&&late&&!db.prepare('SELECT 1 FROM year_carry WHERE period=?').get(period))throw new Notice('Complete the year opening before returning last year’s goods.')
 const history:Entry[]=db.prepare('SELECT snapshot FROM sale_events WHERE invoice=? ORDER BY revision').all(a.invoice).map(x=>JSON.parse(String(x.snapshot)))
 let calc:ReturnType<typeof plan>
 const rule=restored?restored.rule??1:2
 try{calc=plan(s,history,a,!!restored||active===period,rule)}catch(e){throw new Notice((e as Error).message)}
 if(!restored&&late&&a.kind==='Refund'&&s.draft.party&&supplierAccount(view!(),s.draft.party).due<BigInt(calc.value))
  throw new Notice('This return reduced the customer’s balance. Refund only what the shop still owes them.')
 const prefix=({Cancel:'VD',Return:'CN',Collect:'RC',Refund:'RF'})[a.kind]+'/'+(late?period:s.draft.period)+'/'
 // A restored entry keeps its printed number. Gaps are normal after an older backup was restored.
 const seq=restored&&restored.number.startsWith(prefix)?Number(restored.number.slice(prefix.length)):lastNumber(db,prefix.slice(3,8)+prefix.slice(0,2))+1
 if(!Number.isSafeInteger(seq)||seq<1)throw new Notice('Invalid entry number.')
 const number=prefix+String(seq).padStart(6,'0')
 if(number.length>16)throw new Notice('Series exhausted.')
 const movements=calc.parts.map((p,i)=>{
  const lot=s.draft.lines[p.index].lot,reason=a.kind+' '+number+' / '+s.number
  if(restored){
   const id=restored.movements[i]
   if(!db.prepare("SELECT 1 FROM moves WHERE id=? AND kind='Increase' AND lot=? AND period=? AND quantity=? AND reason=?").get(id,lot,period,p.units,reason))throw Error('Missing stock restoration')
   return id
  }
  const request=randomUUID()
  writeStock(db,'move',{period,lot,quantity:String(p.units/1000),kind:'Increase',reason,request})
  return Number(db.prepare('SELECT id FROM moves WHERE request=?').get(request)!.id)
 })
 const event={number,input:a,...calc,...(rule===2&&calc.parts.length?{rule}:{}),...(restored?restored.at?{at:restored.at}:{}:{at:new Date().toISOString()}),movements}
 if(restored&&!isDeepStrictEqual(event,restored))throw Error('Inconsistent restored entry')
 db.prepare('INSERT INTO sale_events VALUES(?,?,?,?,?)').run(number,s.number,a.revision,a.request,JSON.stringify(event))
 for(const id of movements)db.prepare('INSERT INTO event_moves VALUES(?,?)').run(id,number)
 // Dues at 31 March are already part of the next opening.
 if(!late)db.prepare('UPDATE sales SET due=? WHERE number=?').run(Math.max(0,account(s,[...history,event]).net),s.number)
 return a.kind+' '+number+' / '+s.number
}
export function writeEvent(db:DatabaseSync,raw:unknown,view?:()=>View){return post(db,raw,undefined,view)}
export function restoreEvents(db:DatabaseSync,rows:Entry[]){for(const row of rows)post(db,row.input,row)}
