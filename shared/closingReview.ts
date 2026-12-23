import type {View} from './types'
import {journal} from './cash'
export const notes=[500,200,100,50,20,10,5,2,1]
export function noteTotal(counts:number[],loose:number){
 return counts.reduce((sum,n,i)=>sum+n*notes[i]*100,loose)
}
export function bankLines(v:View,date:string,book=journal(v,date)){
 const bills=new Map(v.sales!.map(s=>[s.draft.request,s]))
 return book.lines.flatMap(row=>{
  if(row.date>date||!row.bank)return []
  const bill=bills.get(row.source!)
  const parts:[string,bigint][]=bill?[['UPI',BigInt(bill.result.upi)],['Card',BigInt(bill.result.card)]]:[['',row.bank]]
  return parts.filter(([,n])=>n!==0n).map(([method,n])=>({
   key:[row.source,row.date,method,n].join('/'),date:row.date,label:row.label+' '+method,amount:n
  }))
 })
}
export function reconciliation(lines:ReturnType<typeof bankLines>,checked:Set<string>,closing:bigint){
 const outstanding=lines.filter(l=>!checked.has(l.key))
 const pending=outstanding.reduce((sum,l)=>sum+l.amount,0n)
 return {outstanding,pending,expected:closing-pending}
}
