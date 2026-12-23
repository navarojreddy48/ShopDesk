import type {View} from './types'
import {printedBatch} from './stockFlow'
import {followUps,saleIndex} from './settlement'

const day=(date:string)=>Math.floor(Date.parse(date)/86400000)
export function stockReview(v:View,today:string,quiet=90,cover=30){
 const s=v.inventory!,year=v.profile!.active!
 const start=year+'-04-01',end=(year+1)+'-03-31'
 const asOf=today>end?end:today
 const days=Math.max(0,day(asOf)-day(start)+1)
 const products=new Map(s.products.map(p=>[p.id,{p,stock:0,usable:0,held:0,sold:0,last:'',received:'',target:0,order:0}]))
 const lots=new Map(s.lots.map(b=>[b.id,b]))
 const balances=new Map<number,number>()
 for(const m of s.moves)if(m.period===year)balances.set(m.lot,(balances.get(m.lot)||0)+(m.kind==='Decrease'?-m.quantity:m.quantity))
 const batches=s.lots.flatMap(b=>{
  const x=products.get(b.product)
  if(!x)return []
  const qty=balances.get(b.id)||0
  const blocked=/^\[(CHECK|UNALLOCATED)\]/.test(b.number)
  const left=b.expiry?day(b.expiry)-day(asOf):null
  x.stock+=qty
  if(qty<0||(!blocked&&(left===null||left>=0)&&(!b.made||b.made<=asOf)))x.usable+=qty
  else x.held+=qty
  return [{p:x.p,b,qty,left,blocked,batch:printedBatch(b.number)}]
 })
 function activity(product:number|undefined,date:string,qty:number,received=false){
  const x=products.get(product||0)
  if(!x||date<start||date>asOf)return
  if(received){if(date>x.received)x.received=date;return}
  if(qty>0&&date>x.last)x.last=date
  if(day(asOf)-day(date)<30)x.sold+=qty
 }
 const cancelled=new Set(v.settlements?.filter(e=>e.input.kind==='Cancel'&&e.input.date<=asOf).map(e=>e.input.invoice))
 const invoices=new Map(v.sales?.map(x=>[x.number,x]))
 for(const bill of invoices.values())if(!cancelled.has(bill.number)&&bill.draft.period===year)
  for(const l of bill.draft.lines)activity(lots.get(l.lot)?.product,bill.draft.date,Math.round(+l.quantity*1000))
 const sold=saleIndex(v)
 for(const e of followUps(v))if(e.input.kind==='Return'&&!cancelled.has(e.input.invoice)){
  const bill=sold.get(e.input.invoice)
  if(bill)for(const part of e.parts)activity(lots.get(bill.draft.lines[part.index].lot)?.product,e.input.date,-part.units)
 }
 const docs=new Map(v.purchases?.docs.map(d=>[d.id,d]))
 for(const l of v.purchases?.lines||[]){
  const d=docs.get(l.document)
  if(d&&l.lot&&(d.kind==='Receipt'||d.kind==='Bill'&&!l.source))activity(lots.get(l.lot)?.product,d.date,0,true)
 }
 const imported=new Set(v.masters?.details.filter(m=>m.kind==='product'&&m.period===year).map(m=>m.id))
 const sku=new Map(s.products.filter(p=>imported.has(p.id)).map(p=>[p.sku,p.id]))
 for(const d of v.originals||[])if(['SV','SR','DR','PV'].includes(d.type))for(const l of d.details){
  const q=Math.round(Math.abs(Number(l.qty))*1000)
  if(Number.isSafeInteger(q)&&q)activity(sku.get(l.sku||''),d.date,d.type==='SR'?-q:q,d.type==='DR'||d.type==='PV')
 }
 const items=[...products.values()]
 for(const x of items){
  x.sold=Math.max(0,x.sold)
  const step=['bag','pack','unit'].includes(x.p.unit)?1000:1
  x.target=Math.max(x.p.minimum,Math.ceil(x.sold*cover/Math.max(1,Math.min(days,30))))
  x.order=Math.max(0,Math.ceil((x.target-x.usable)/step)*step)
 }
 const dead=items.filter(x=>x.stock>0&&days>=quiet&&(!x.last||day(asOf)-day(x.last)>=quiet)&&(!x.received||day(asOf)-day(x.received)>=quiet))
 const reorder=items.filter(x=>x.order>0).sort((a,b)=>a.usable-b.usable)
 const expiry=batches.filter(x=>x.qty>0&&x.left!==null&&x.left<=90).sort((a,b)=>a.left!-b.left!)
 return {items,batches,expiry,dead,reorder,days,asOf}
}
