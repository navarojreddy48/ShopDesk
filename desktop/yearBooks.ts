import {DatabaseSync} from 'node:sqlite'
import {z} from 'zod'
import type {View} from '../shared/types'
import {cashEntries} from './cash'
import {purchases} from './purchases'
import {sales} from './sales'
import {entries,lateReturns} from './settlement'

const n=z.number().int(),id=n.positive(),year=n.min(1900).max(2199),whole=z.string().regex(/^-?\d{1,15}$/)
const record=z.strictObject({
 period:year,revision:id,request:z.string().uuid(),created:z.iso.datetime(),
 lots:z.array(z.strictObject({lot:id,closing:n,movement:id,quantity:n})),
 parties:z.array(z.strictObject({party:id,closing:whole,revision:id,items:z.array(z.tuple([z.iso.date(),whole]))})),
 cash:z.array(z.strictObject({account:z.enum(['Cash','Bank']),closing:whole,request:z.string().uuid(),counted:z.boolean()}))
})
export const carrySchema=z.array(record)
export type Carry=z.infer<typeof record>
export const carryTable='CREATE TABLE IF NOT EXISTS year_carry(period INTEGER NOT NULL REFERENCES years(start),revision INTEGER NOT NULL,request TEXT NOT NULL UNIQUE,snapshot TEXT NOT NULL,PRIMARY KEY(period,revision)) STRICT'
export function carries(db:DatabaseSync,period?:number):Carry[]{
 const query=db.prepare('SELECT snapshot FROM year_carry '+(period?'WHERE period=? ':'')+'ORDER BY period,revision')
 return (period?query.all(period):query.all()).map(r=>record.parse(JSON.parse(String(r.snapshot))))
}
export const started=(db:DatabaseSync,period:number)=>!!db.prepare('SELECT 1 FROM year_carry WHERE period=?').get(period)

// Records that affect one financial year, including credit notes for the previous year's sales.
export function yearBooks(db:DatabaseSync,period:number):View{
 const all=purchases(db,true),docs=all.docs.filter(d=>d.period===period),ids=new Set(docs.map(d=>d.id))
 return {first:false,profile:{active:period} as View['profile'],
  sales:sales(db,true,period),settlements:entries(db,true,period),late:lateReturns(db,period),
  cash:cashEntries(db,true).filter(c=>c.period===period),
  purchases:{docs,lines:all.lines.filter(l=>ids.has(l.document))},
  book:{people:db.prepare('SELECT * FROM parties').all(),entries:db.prepare('SELECT * FROM openings WHERE period=? ORDER BY party,revision').all(period)} as unknown as View['book'],
  openingItems:openingItems(db,period)}
}
// Bill dates behind a carried opening. A later manual correction makes them out of date.
export function openingItems(db:DatabaseSync,period:number){
 const out:NonNullable<View['openingItems']>={}
 for(const c of carries(db,period))for(const p of c.parties)out[p.party]={revision:p.revision,items:p.items}
 return out
}
