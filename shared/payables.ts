import type {View} from './types'
import {followUps} from './settlement'
import {partyChange} from './cash'
export function billPaid(d:{adjustments?:{payment?:{cash:number,upi:number,card:number}}}){
 const p=d.adjustments?.payment
 return p?BigInt(p.cash)+BigInt(p.upi)+BigInt(p.card):0n
}
// Positive means the shop owes the party. Use the same signs as the party ledger, reversed.
export function supplierAccount(v:View,id:number,excludeSale?:string){
 const opening=v.book!.entries.filter(e=>e.party===id).at(-1)
 const initial=opening?BigInt(opening.amount)*(opening.side==='Debit'?-1n:1n):0n
 const docs=v.purchases!.docs.filter(d=>d.party===id)
 const totals=new Map<number,bigint>()
 for(const l of v.purchases!.lines)totals.set(l.document,(totals.get(l.document)||0n)+BigInt(l.amount))
 const impact=docs.map(d=>({...d,value:(totals.get(d.id)||0n)*(d.kind==='Bill'?1n:-1n)-billPaid(d)}))
 const invoices=new Set<string>()
 let receivable=0n
 for(const c of v.cash||[]){
  const moved=partyChange(c)
  if(moved?.party===id)receivable+=moved.change
 }
 for(const s of v.sales??[]){
  if(s.draft.party!==id||s.number===excludeSale)continue
  invoices.add(s.number)
  receivable+=BigInt(s.result.due)
 }
 for(const x of v.late?.sales??[])if(x.sale.draft.party===id)invoices.add(x.sale.number)
 for(const e of followUps(v)){
  if(invoices.has(e.input.invoice))receivable+=e.input.kind==='Refund'?BigInt(e.value):-BigInt(e.value)
 }
 return {initial,impact,due:impact.reduce((n,d)=>n+d.value,initial-receivable)}
}
export function money(value:bigint){
 const n=value<0n?-value:value
 return (value<0n?'−':'')+'₹'+(n/100n).toLocaleString('en-IN')+'.'+String(n%100n).padStart(2,'0')
}
