import {billPaid} from './payables'
import type {View} from './types'
import {partyChange} from './cash'
import {units,followUps,saleIndex,returnedEarlier} from './settlement'

function row(){
 return {sales:0n,credits:0n,base:0n,cost:0n,missing:0,bills:0n,returns:0n,paid:0n,received:0n,refund:0n}
}
export function report(v:View,monthly:boolean){
 const periods=new Map<string,ReturnType<typeof row>>(),total=row()
 const post=(date:string,update:(r:ReturnType<typeof row>)=>void)=>{
  const key=date.slice(0,monthly?7:10)
  if(!periods.has(key))periods.set(key,row())
  update(periods.get(key)!);update(total)
 }
 const accounts=new Map(v.book!.people.map(p=>[p.id,{p,opening:0n,sales:0n,purchases:0n}]))
 for(const e of v.book!.entries)accounts.get(e.party)!.opening=BigInt(e.amount)*(e.side==='Debit'?1n:-1n)
 const invoices=saleIndex(v)
 const returned=returnedEarlier(v)
 for(const s of v.sales!){
  const x=s.result
  post(s.draft.date,r=>{
   r.sales+=BigInt(x.total);r.base+=BigInt(x.base);r.received+=BigInt(x.total-x.due)
   for(const [i,l] of s.draft.lines.entries()){
    const cost=savedCost(s.details[i].costRate,l.gst,units(l.quantity))
    if(cost===undefined)r.missing++
    else r.cost+=cost
   }
  })
  if(s.draft.party)accounts.get(s.draft.party)!.sales+=BigInt(x.due)
 }
 for(const c of v.cash||[]){
  const moved=partyChange(c)
  if(!moved)continue
  if(c.supplier)accounts.get(moved.party)!.purchases-=moved.change
  else accounts.get(moved.party)!.sales+=moved.change
  post(c.date,r=>{if(c.supplier)r.paid+=moved.change;else r.received-=moved.change})
 }
 let walkIn=0n
 for(const e of followUps(v)){
  const s=invoices.get(e.input.invoice)!,value=BigInt(e.value),kind=e.input.kind
  post(e.input.date,r=>{
   if(kind==='Refund')r.refund+=value
   else if(kind==='Collect')r.received+=value
   else{
    r.credits+=value
    for(const part of e.parts){
     const key=s.number+'/'+part.index,prior=returned.get(key)||0
     const rate=s.details[part.index].costRate,gst=s.draft.lines[part.index].gst
     const a=savedCost(rate,gst,prior),b=savedCost(rate,gst,prior+part.units)
     r.base-=BigInt(part.base)
     if(a===undefined||b===undefined)r.missing++
     else r.cost-=b-a
    }
   }
  })
  // Update only once after posting to both the period and the year.
  for(const part of e.parts||[]){
   const key=s.number+'/'+part.index
   returned.set(key,(returned.get(key)||0)+part.units)
  }
  const change=kind==='Refund'?value:-value
  if(s.draft.party)accounts.get(s.draft.party)!.sales+=change
  else walkIn+=change
 }
 const amounts=new Map<number,bigint>()
 for(const l of v.purchases!.lines)amounts.set(l.document,(amounts.get(l.document)||0n)+BigInt(l.amount))
 for(const d of v.purchases!.docs){
  if(d.kind==='Receipt')continue
  const value=amounts.get(d.id)||0n
  accounts.get(d.party)!.purchases+=d.kind==='Bill'?value-billPaid(d):-value
  post(d.date,r=>{
   if(d.kind==='Bill'){r.bills+=value;r.paid+=billPaid(d)}
   else if(d.kind==='Return')r.returns+=value
   else r.paid+=value
  })
 }
 for(const d of v.originals||[])post(d.date,r=>{
  if(d.type==='SV'){r.sales+=d.amount;r.missing++}
  if(d.type==='SR'){r.credits+=d.amount;r.missing++}
  if(d.type==='PV')r.bills+=d.amount
  if(d.type==='RP')r.returns+=d.amount
 })
 const balances=Array.from(accounts.values(),a=>({...a,net:a.opening+a.sales-a.purchases}))
 return {total,balances,walkIn,periods:[...periods].sort(([a],[b])=>a.localeCompare(b))}
}
export function estimate(r:ReturnType<typeof row>){
 if(r.missing)return null
 return r.base-r.cost
}

// Inclusive rate in millionths of a rupee, quantity in thousandths, output in paise.
export function savedCost(rate:string|undefined,gst:string,quantity:number){
 if(!rate||!(Number(rate)>0))return
 const [whole,fraction='']=rate.split('.')
 const micros=BigInt(whole+fraction.padEnd(6,'0'))
 const divisor=1000n*(10000n+BigInt(Math.round(Number(gst)*100)))
 return (micros*BigInt(quantity)+divisor/2n)/divisor
}
