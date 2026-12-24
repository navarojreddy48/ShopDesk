import type {View} from './types'
import {supplierAccount} from './payables'
import {account} from './settlement'
import {partyChange} from './cash'

export function collectionPlan(v:View,party:number,date:string,amount:number){
 const {initial,due}=supplierAccount(v,party)
 const paid=(v.cash||[]).reduce((n,c)=>c.customer===party?n-partyChange(c)!.change:n,0n)
 const opening=Number(-initial-paid)
 const sources:{invoice:string,revision:number,available:number}[]=[]
 if(opening>0)sources.push({invoice:'',revision:0,available:opening})
 const bills=[...(v.sales||[])].reverse().filter(s=>s.draft.party===party&&s.draft.date<=date)
 bills.sort((a,b)=>a.draft.date.localeCompare(b.draft.date))
 for(const s of bills){
  const {net,history}=account(s,v.settlements||[])
  if(net>0&&(history.at(-1)?.input.date||s.draft.date)<=date)
   sources.push({invoice:s.number,revision:history.length,available:net})
 }
 const limit=Math.max(0,Math.min(Number(-due),sources.reduce((n,s)=>n+s.available,0),999999999999))
 let left=amount
 const parts=[]
 for(const s of sources){
  if(!(left>0))break
  const value=Math.min(left,s.available)
  parts.push({invoice:s.invoice,revision:s.revision,value})
  left-=value
 }
 return {limit,parts}
}
