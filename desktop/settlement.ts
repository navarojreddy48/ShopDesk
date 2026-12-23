import {DatabaseSync} from 'node:sqlite'
import {z} from 'zod'
import {randomUUID} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import type {Invoice} from '../shared/sales'
import {account,plan,type Entry} from '../shared/settlement'
import {Notice,writeStock} from './inventory'
const input=z.strictObject({invoice:z.string().max(16),request:z.string().uuid(),revision:z.number().int().nonnegative(),
 kind:z.enum(['Return','Cancel','Collect','Refund']),date:z.iso.date(),note:z.string().trim().min(1).max(160),method:z.string().max(12),amount:z.string().max(15),quantities:z.array(z.string().max(14)).max(100)})
const n=z.number().int().nonnegative()
export const eventSchema=z.array(z.strictObject({number:z.string().max(16),input,value:n,rounding:z.number().int(),movements:z.array(n),parts:z.array(z.strictObject({index:n,units:n,base:n,cg:n,sg:n,ig:n}))}))
export function migrateEvents(db:DatabaseSync){
 db.exec('BEGIN IMMEDIATE')
 try{db.exec(`
 CREATE TABLE sale_events(number TEXT PRIMARY KEY,invoice TEXT NOT NULL REFERENCES sales(number),revision INTEGER NOT NULL,request TEXT NOT NULL UNIQUE,snapshot TEXT NOT NULL,UNIQUE(invoice,revision)) STRICT;
 CREATE TABLE event_moves(movement INTEGER PRIMARY KEY REFERENCES moves(id),number TEXT NOT NULL REFERENCES sale_events(number)) STRICT;
 PRAGMA user_version=8; COMMIT;`)}catch(e){db.exec('ROLLBACK');throw e}
}
export function entries(db:DatabaseSync,all=false):Entry[]{
 return db.prepare('SELECT snapshot FROM sale_events '+(all?'':'WHERE invoice IN (SELECT number FROM sales WHERE period=(SELECT active FROM profile))')+' ORDER BY rowid').all().map(r=>JSON.parse(String(r.snapshot)))
}
function post(db:DatabaseSync,raw:unknown,restored?:Entry){
 const a=input.parse(raw)
 const existing=db.prepare('SELECT snapshot FROM sale_events WHERE request=?').get(a.request)
 if(existing){
  if(!restored&&isDeepStrictEqual(JSON.parse(String(existing.snapshot)).input,a))return ''
  throw new Notice('Duplicate request.')
 }
 const row=db.prepare('SELECT snapshot FROM sales WHERE number=?').get(a.invoice)
 if(!row)throw new Notice('Invoice unavailable.')
 const s:Invoice=JSON.parse(String(row.snapshot))
 if(!restored&&db.prepare('SELECT active FROM profile').get()?.active!==s.draft.period)throw new Notice('Select the invoice year first.')
 const history:Entry[]=db.prepare('SELECT snapshot FROM sale_events WHERE invoice=? ORDER BY revision').all(a.invoice).map(x=>JSON.parse(String(x.snapshot)))
 let calc:ReturnType<typeof plan>
 try{calc=plan(s,history,a)}catch(e){throw new Notice((e as Error).message)}
 const prefix=({Cancel:'VD',Return:'CN',Collect:'RC',Refund:'RF'})[a.kind]+'/'+s.draft.period+'/'
 const seq=Number(db.prepare('SELECT count(*) n FROM sale_events WHERE number LIKE ?').get(prefix+'%')!.n)+1
 const number=prefix+String(seq).padStart(6,'0')
 if(number.length>16)throw new Notice('Series exhausted.')
 const movements=calc.parts.map((p,i)=>{
  const lot=s.draft.lines[p.index].lot,period=s.draft.period,reason=a.kind+' '+number+' / '+s.number
  if(restored){
   const id=restored.movements[i]
   if(!db.prepare("SELECT 1 FROM moves WHERE id=? AND kind='Increase' AND lot=? AND period=? AND quantity=? AND reason=?").get(id,lot,period,p.units,reason))throw Error('Missing stock restoration')
   return id
  }
  const request=randomUUID()
  writeStock(db,'move',{period,lot,quantity:String(p.units/1000),kind:'Increase',reason,request})
  return Number(db.prepare('SELECT id FROM moves WHERE request=?').get(request)!.id)
 })
 const event={number,input:a,...calc,movements}
 if(restored&&!isDeepStrictEqual(event,restored))throw Error('Inconsistent restored entry')
 db.prepare('INSERT INTO sale_events VALUES(?,?,?,?,?)').run(number,s.number,a.revision,a.request,JSON.stringify(event))
 for(const id of movements)db.prepare('INSERT INTO event_moves VALUES(?,?)').run(id,number)
 db.prepare('UPDATE sales SET due=? WHERE number=?').run(Math.max(0,account(s,[...history,event]).net),s.number)
 return a.kind+' '+number+' / '+s.number
}
export function writeEvent(db:DatabaseSync,raw:unknown){return post(db,raw)}
export function restoreEvents(db:DatabaseSync,rows:Entry[]){for(const row of rows)post(db,row.input,row)}
