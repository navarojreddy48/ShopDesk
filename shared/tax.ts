import type {View} from './types'
import type {TaxReview} from '../desktop/tax'
import type {Invoice} from './sales'
import {units} from './settlement'
export const keys=['base','cg','sg','ig'] as const
type Split=TaxReview['books']
export const values=(x:Split,sign=1n)=>keys.map(k=>BigInt(x[k])*sign)
export const zero=()=>keys.map(()=>0n)
export function plus(a:bigint[],b:bigint[]){return a.map((x,i)=>x+b[i])}
export function gstReport(v:View,month:string){
 const include=(date:string)=>date.startsWith(month)
 const sales:{date:string,ref:string,original:string,party:string,mode:string,amounts:bigint[],total:bigint,round:bigint,kind:string}[]=[]
 const groups=new Map<string,{labels:string[],qty:bigint,amounts:bigint[]}>()
 function group(s:Invoice,i:number,q:bigint,a:bigint[]){
  const d=s.details[i],labels=[d.hsn||'Missing HSN',s.customerGST?'GSTIN':'No GSTIN',s.draft.tax,Number(s.draft.lines[i].gst)+'%',d.unit]
  const key=JSON.stringify(labels),g=groups.get(key)||{labels,qty:0n,amounts:zero()}
  g.qty+=q;g.amounts=plus(g.amounts,a);groups.set(key,g)
 }
 const index=new Map(v.sales!.map(s=>[s.number,s]))
 const party=(s:Invoice)=>s.customer+' / '+(s.customerGST||'No GSTIN')
 for(const s of v.sales!)if(include(s.draft.date)){
  const r=s.result
  sales.push({date:s.draft.date,ref:s.number,original:'',party:party(s),mode:s.draft.tax,amounts:values(r),total:BigInt(r.total),round:BigInt(r.rounding),kind:'Sale'})
  r.lines.forEach((l,i)=>group(s,i,BigInt(units(s.draft.lines[i].quantity)),values(l)))
 }
 for(const e of v.settlements!)if(e.parts.length&&include(e.input.date)){
  const s=index.get(e.input.invoice)!
  let amounts=zero()
  for(const p of e.parts){
   const a=values(p,-1n)
   group(s,p.index,-BigInt(p.units),a);amounts=plus(amounts,a)
  }
  sales.push({date:e.input.date,ref:e.number,original:s.number,party:party(s),mode:s.draft.tax,amounts,total:-BigInt(e.value),round:-BigInt(e.rounding),kind:e.input.kind==='Cancel'?'Cancellation':'Credit note'})
 }
 sales.sort((a,b)=>a.date.localeCompare(b.date))
 const output=sales.reduce((n,x)=>plus(n,x.amounts),zero())
 const hsn=[...groups.values()].sort((a,b)=>a.labels[0].localeCompare(b.labels[0]))
 const difference=hsn.reduce((n,x)=>plus(n,x.amounts.map(y=>-y)),output)
 const totals=new Map<number,bigint>()
 for(const l of v.purchases!.lines)totals.set(l.document,(totals.get(l.document)||0n)+BigInt(l.amount))
 const people=new Map(v.book!.people.map(p=>[p.id,p]))
 const latest=new Map(v.tax!.map(x=>[x.document,x]))
 const purchases=v.purchases!.docs.filter(d=>include(d.date)&&['Bill','Return'].includes(d.kind)&&totals.get(d.id)).map(d=>{
  const review=latest.get(d.id),sign=d.kind==='Bill'?1n:-1n
  const amounts=review?values(review.books,sign):null
  const portal=review?.portal?values(review.portal,sign):null
  const diff=amounts&&portal?amounts.map((x,i)=>x-portal[i]):null
  const state=!review?'Tax pending':!diff?'2B unchecked':diff.some(x=>x!==0n)?'Difference':'Amounts match'
  return {d,person:people.get(d.party)!,review,amounts,portal,diff,state,total:totals.get(d.id)!*sign}
 }).sort((a,b)=>a.d.date.localeCompare(b.d.date))
 const input=purchases.reduce((n,p)=>plus(n,p.amounts||zero()),zero())
 return {sales,hsn,purchases,output,input,difference}
}
