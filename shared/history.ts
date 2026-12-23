import {dateText} from './dates'
import {printedBatch} from './stockFlow'
import type {View} from './types'
import {account} from './settlement'
export const shortcuts:Record<string,string>={
 'Fertilizer Sale Retail':'FR','Seed Sale Retail':'SR','Pesticide Sale Retail':'PR',
 'Fertilizer Sale Wholesale':'FW','Seed Sale Wholesale':'SW','Pesticide Sale Wholesale':'PW'
}
export const buying=['Fertilizer Purchase','Seed Purchase','Pesticide Purchase']
export type Filter={query:string,from:string,to:string,method:string,status:string,page?:number}
export const emptyFilter:Filter={query:'',from:'',to:'',method:'',status:''}
export function transactions(v:View,purchase:boolean){
 const payments=new Map(v.cash!.filter(c=>c.kind==='Supplier method').map(c=>[c.payment,c.account]))
 const parties=new Map(v.book!.people.map(p=>[p.id,p]))
 const products=new Map(v.inventory!.products.map(p=>[p.id,p]))
 const lots=new Map(v.inventory!.lots.map(l=>[l.id,l]))
 const docs=new Map(v.purchases!.docs.map(d=>[d.id,d]))
 const sources=new Map(v.purchases!.lines.map(l=>[l.id,l.document]))
 const byDoc=new Map<number,NonNullable<View['purchases']>['lines']>()
 for(const l of v.purchases!.lines){
  if(!byDoc.has(l.document))byDoc.set(l.document,[])
  byDoc.get(l.document)!.push(l)
 }
 const events=new Map<string,NonNullable<View['settlements']>>()
 for(const e of v.settlements!){
  if(!events.has(e.input.invoice))events.set(e.input.invoice,[])
  events.get(e.input.invoice)!.push(e)
 }
 const rows=purchase?v.purchases!.docs.map(d=>{
  const p=parties.get(d.party)!,lines=byDoc.get(d.id)||[]
  const details=lines.map(l=>{
   const lot=lots.get(l.lot!),item=products.get(lot?.product!)
   const source=docs.get(sources.get(l.source!)!)
   return {item:item?item.sku+' / '+item.name+(printedBatch(lot!.number)?' / '+printedBatch(lot!.number):''):'Payment',qty:item?l.quantity/1000+' '+item.unit:'—',source:source?source.kind+' '+source.ref:v.sourceRefs?.[l.source!]||'—',amount:BigInt(l.amount)}
  })
  return {id:String(d.id),ref:d.ref,party:p.name+' / '+p.code,date:d.date,status:d.kind,methods:d.adjustments?.payment?Object.entries(d.adjustments.payment).filter(([,v])=>v>0).map(([k])=>k==='upi'?'UPI':k[0].toUpperCase()+k.slice(1)):d.kind==='Payment'?[payments.get(d.id)||'Unassigned']:[],amount:details.reduce((n,l)=>n+l.amount,0n),net:null,note:d.note,details}
 }):v.sales!.map(s=>{
  const r=s.result,b=account(s,events.get(s.number)||[])
  const methods=new Set<string>()
  if(r.cash)methods.add('Cash')
  if(r.card)methods.add('Card')
  if(r.upi)methods.add('UPI')
  if(r.due)methods.add('Credit')
  for(const e of b.history)if(e.input.kind==='Collect')methods.add(e.input.method)
  const details=s.details.map((d,i)=>({item:d.sku+' / '+d.name+(printedBatch(d.batch)?' / '+printedBatch(d.batch):''),qty:s.draft.lines[i].quantity+' '+d.unit,source:'',amount:BigInt(r.lines[i].total)}))
  return {id:s.draft.request,previous:s.internalNumber,ref:s.number,party:s.customer,date:s.draft.date,status:b.status,methods:[...methods],amount:BigInt(r.total),net:b.net,note:'',details}
 })
 const originals=(v.originals||[]).filter(x=>purchase?!['SV','SR'].includes(x.type):['SV','SR'].includes(x.type))
 return [...rows,...originals].sort((a,b)=>b.date.localeCompare(a.date))
}
export function matching(rows:ReturnType<typeof transactions>,f:Filter){
 const q=f.query.toLowerCase().trim().replace(/^sv\//,'')
 return rows.filter(r=>(!f.from||r.date>=f.from)&&(!f.to||r.date<=f.to)&&(!f.status||r.status===f.status)&&(!f.method||r.methods.includes(f.method))&&
 [r.ref,'previous' in r?String(r.previous||''):'',r.party,dateText(r.date),r.note,...r.details.flatMap(x=>[x.item,x.source])].some(x=>x.toLowerCase().includes(q)))
}
