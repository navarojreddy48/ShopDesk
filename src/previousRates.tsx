import {useState} from 'react'
import type {View} from '../shared/types'

type Price={date:string,ref:string,rate:number}
export function previousRates(v:View,side:'sale'|'purchase',party:number|null,date:string,exclude?:string){
 const result=new Map<number,Price[]>()
 const person=v.book?.people.find(p=>p.id===party)
 if(!person)return result
 const year=v.profile!.active
 const lots=new Map(v.inventory!.lots.map(l=>[l.id,l.product]))
 function record(product:number|undefined,day:string,ref:string,rate:number){
  if(!product||!day||(date&&day>date)||!Number.isFinite(rate)||rate<=0)return
  const rows=result.get(product)||[]
  if(rows.some(x=>x.ref===ref&&x.date===day&&x.rate===rate))return
  rows.unshift({date:day,ref,rate})
  rows.sort((a,b)=>b.date.localeCompare(a.date))
  result.set(product,rows.slice(0,5))
 }
 // Only use archive identifiers that came from the same year's master import.
 if(v.originals?.length&&v.masters?.details.some(m=>m.kind==='party'&&m.id===party&&m.period===year)){
  const ids=new Set(v.masters.details.filter(m=>m.kind==='product'&&m.period===year).map(m=>m.id))
  const products=new Map(v.inventory!.products.filter(p=>ids.has(p.id)).map(p=>[p.sku,p.id]))
  for(const doc of v.originals){
   if(doc.accountCode!==person.code||doc.type!==(side==='sale'?'SV':'PV'))continue
   for(const line of doc.details)if(line.sku)record(products.get(line.sku),doc.date,doc.ref,Number(line.source))
  }
 }
 if(side==='sale'){
  const cancelled=new Set(v.settlements?.filter(e=>e.input.kind==='Cancel').map(e=>e.input.invoice))
  // Sales arrive newest first. On the same date the last posted line wins.
  for(const bill of [...(v.sales||[])].reverse()){
   const d=bill.draft
   if(d.period!==year||d.party!==party||d.request===exclude||cancelled.has(bill.number))continue
   for(const line of d.lines)record(lots.get(line.lot),d.date,bill.number,Number(line.rate))
  }
 }else{
  const bills=new Map(v.purchases?.docs.filter(b=>b.kind==='Bill'&&b.party===party&&b.period===year&&b.request!==exclude).map(b=>[b.id,b]))
  const indices=new Map<number,number>()
  for(const line of v.purchases?.lines||[]){
   const bill=bills.get(line.document)
   if(!bill)continue
   const i=indices.get(bill.id)||0
   indices.set(bill.id,i+1)
   if(!line.lot||!line.quantity)continue
   const a=bill.adjustments
   const rate=Number(a?.rates?.[i])||Number(a?.amounts[i]??line.amount/100)*1000/line.quantity
   record(lots.get(line.lot),bill.date,bill.ref,rate)
  }
 }
 return result
}

const rupees=new Intl.NumberFormat('en-IN',{minimumFractionDigits:2,maximumFractionDigits:6})
export function PreviousRate({price}:{price?:Price[]}){
 const [expanded,toggle]=useState(false)
 if(!price?.length)return null
 return <div className="rateHistory">
  <button type="button" aria-expanded={expanded} title="View up to five previous rates" onClick={()=>toggle(!expanded)}>Previous ₹{rupees.format(price[0].rate)}</button>
  {expanded&&<span>{price.map((p,i)=><small key={i}><b>₹{rupees.format(p.rate)}</b> · {p.date.split('-').reverse().join('-')} · {p.ref}</small>)}</span>}
 </div>
}
