import {DatabaseSync} from 'node:sqlite'
import {journal} from '../shared/cash'

import {purchases} from './purchases'
import {sales} from './sales'
import {entries} from './settlement'
import {cashEntries} from './cash'

// Calculate from posted records only. Never treat archived invoice totals as unpaid.
export function priorClosing(db:DatabaseSync,period:number){
 const out:Record<number,string>={}
 const year=period-1
 if(!db.prepare('SELECT 1 FROM years WHERE start=?').get(year))return out
 const balances=new Map<number,bigint>()
 for(const e of db.prepare('SELECT party,amount,side FROM openings WHERE period=? ORDER BY revision').all(year))
  balances.set(Number(e.party),BigInt(Number(e.amount))*(e.side==='Debit'?1n:-1n))
 const bills=sales(db,true).filter(s=>s.draft.period===year)
 const keys=new Set(bills.map(s=>s.number))
 const all=purchases(db,true)
 const docs=all.docs.filter(d=>d.period===year)
 const ids=new Set(docs.map(d=>d.id))
 const {lines}=journal({first:false,sales:bills,settlements:entries(db,true).filter(e=>keys.has(e.input.invoice)),
  cash:cashEntries(db,true).filter(c=>c.period===year),purchases:{docs,lines:all.lines.filter(l=>ids.has(l.document))}},period+'-03-31')
 for(const row of lines)if(row.party)balances.set(row.party,(balances.get(row.party)||0n)+row.change)
 for(const [id,n] of balances)out[id]=String(n)
 // Legacy imports use distinct party IDs for each year. Never join on name alone.
 if(balances.size){
  const rows=db.prepare("SELECT p.id,p.name,p.kind,p.gstin,p.phone,json_extract(m.snapshot,'$.period') AS fy FROM parties p JOIN master_details m ON m.id=p.id AND m.kind='party' WHERE json_extract(m.snapshot,'$.period') IN (?,?)").all(year,period)
  const pairs=new Map<string,{from:number[],to:number[]}>()
  for(const p of rows){
   const contact=p.gstin?'gst/'+p.gstin:/^[0-9]{10}$/.test(String(p.phone))?'phone/'+p.phone:''
   if(!contact)continue
   const key=JSON.stringify([String(p.name).trim().toUpperCase(),p.kind,contact])
   const pair=pairs.get(key)??{from:[],to:[]}
   pair[p.fy===year?'from':'to'].push(Number(p.id))
   pairs.set(key,pair)
  }
  for(const {from,to} of pairs.values())if(from.length===1&&to.length===1&&balances.has(from[0])&&!balances.has(to[0]))
   out[to[0]]=String(balances.get(from[0]))
 }
 return out
}
